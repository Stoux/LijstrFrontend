import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { addToGroupList } from '../../core/api/fn/films/add-to-group-list';
import { ensureTitle } from '../../core/api/fn/films/ensure-title';
import type { TitleHit } from '../../core/api/models';
import { CurrentGroup } from '../../core/auth/current-group';
import { apiContext } from '../../core/http/api-context';
import { Notifier } from '../../core/notify/notifier';
import { TitleWrites, myTitleOf, withState } from '../../shared/titles/title-writes';

/** Stable key for a hit, ours or TMDB's. */
export const hitKey = (hit: TitleHit) => (hit.id ? `l${hit.id}` : `t${hit.tmdbId}`);

/**
 * What you can do with a search or discover hit. A TMDB hit we don't have yet is pulled into the
 * catalog first (`ensure`, step one); adding it to the group list is step two.
 */
@Injectable({ providedIn: 'root' })
export class TitleHits {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly group = inject(CurrentGroup);
  private readonly writes = inject(TitleWrites);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);

  /** TMDB id → our id, once ensured. */
  private readonly ensured = new Map<number, number>();
  /** Hits added to the group list in this session (by key), on top of `onGroupLists`. */
  readonly added = signal<ReadonlySet<string>>(new Set());
  readonly busy = signal<ReadonlySet<string>>(new Set());
  /** Wil zien as toggled here, on top of the hit's own `mine.w`. */
  private readonly wanted = signal<ReadonlyMap<string, boolean>>(new Map());

  onGroupList(hit: TitleHit): boolean {
    const groupId = this.group.group()?.id;
    return (
      this.added().has(hitKey(hit)) || (groupId !== undefined && hit.onGroupLists.includes(groupId))
    );
  }

  /** Our title id for a hit, pulling it in from TMDB when needed. */
  async idOf(hit: TitleHit): Promise<number> {
    if (hit.id) {
      return hit.id;
    }
    const tmdbId = hit.tmdbId as number;
    const known = this.ensured.get(tmdbId);
    if (known) {
      return known;
    }
    const kind = hit.kind === 'show' ? 'show' : 'movie';
    const { id } = await this.api.invoke(
      ensureTitle,
      { body: { kind, tmdbId } },
      apiContext({ quiet: true }),
    );
    this.ensured.set(tmdbId, id);
    return id;
  }

  async open(hit: TitleHit): Promise<void> {
    const id = await this.run(hit, () => this.idOf(hit));
    if (id) {
      void this.router.navigate([hit.kind === 'show' ? '/series' : '/film', id]);
    }
  }

  async log(hit: TitleHit): Promise<void> {
    const id = await this.run(hit, () => this.idOf(hit));
    if (id) {
      void this.router.navigate([hit.kind === 'show' ? '/series' : '/film', id, 'loggen']);
    }
  }

  wants(hit: TitleHit): boolean {
    return this.wanted().get(hitKey(hit)) ?? !!hit.mine?.w;
  }

  async want(hit: TitleHit): Promise<void> {
    const key = hitKey(hit);
    const next = !this.wants(hit);
    this.setWanted(key, next);
    const id = await this.run(hit, () => this.idOf(hit));
    if (!id) {
      this.setWanted(key, !next);
      return;
    }
    const previous = { ...myTitleOf(id, hit.mine ?? null), w: !next };
    const body = { w: next };
    const result = await this.writes.setState(id, body, withState(previous, body), previous);
    if (!result) {
      this.setWanted(key, !next);
    }
  }

  private setWanted(key: string, value: boolean): void {
    this.wanted.update((m) => new Map(m).set(key, value));
  }

  /** Step two: on the group list, so it shows up in everyone's Films and Openstaand. */
  async addToGroup(hit: TitleHit): Promise<void> {
    const slug = this.group.slug();
    if (!slug) {
      return;
    }
    const key = hitKey(hit);
    this.added.update((s) => new Set(s).add(key));
    const ok = await this.run(hit, async () => {
      const titleId = await this.idOf(hit);
      await this.api.invoke(addToGroupList, { slug, titleId }, apiContext({ quiet: true }));
      return titleId;
    });
    if (ok) {
      this.notifier.success(
        this.transloco.translate('films.hits.added', { group: this.group.group()?.name ?? '' }),
      );
    } else {
      this.added.update((s) => {
        const next = new Set(s);
        next.delete(key);
        return next;
      });
    }
  }

  private async run(hit: TitleHit, work: () => Promise<number>): Promise<number | null> {
    const key = hitKey(hit);
    this.busy.update((s) => new Set(s).add(key));
    try {
      return await work();
    } catch {
      this.notifier.error(this.transloco.translate('films.hits.failed'));
      return null;
    } finally {
      this.busy.update((s) => {
        const next = new Set(s);
        next.delete(key);
        return next;
      });
    }
  }
}

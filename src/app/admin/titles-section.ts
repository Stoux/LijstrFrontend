import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { adminDismissDuplicate } from '../core/api/fn/admin/admin-dismiss-duplicate';
import { adminDuplicateTitles } from '../core/api/fn/admin/admin-duplicate-titles';
import { adminMergeTitles } from '../core/api/fn/admin/admin-merge-titles';
import { adminRefreshTitle } from '../core/api/fn/admin/admin-refresh-title';
import { adminRematchTitle } from '../core/api/fn/admin/admin-rematch-title';
import { adminTitleByTmdb } from '../core/api/fn/admin/admin-title-by-tmdb';
import { getTitle } from '../core/api/fn/titles/get-title';
import type { Duplicate, TitleMeta, TitleSummary } from '../core/api/models';
import { apiContext } from '../core/http/api-context';
import { problemOf } from '../core/http/problem';
import { Notifier } from '../core/notify/notifier';
import { valueOr } from '../core/resource';
import { TMDB } from '../shared/ui/tmdb';

const key = (d: Duplicate) => `${d.a.title.id}-${d.b.title.id}`;

/**
 * Duplicate films (merge or "not a duplicate") and fixing a wrong TMDB match (refresh, rematch;
 * when the right film is already another title, merge into that one). Films only.
 */
@Component({
  selector: 'app-titles-section',
  imports: [TranslocoDirective, HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'admin.titles'"
      class="space-y-8"
      data-testid="admin-titles"
    >
      <div>
        <h2 class="font-semibold">{{ t('dupes') }}</h2>
        <p class="text-muted-foreground mt-1 mb-3 text-sm">{{ t('dupesText') }}</p>
        @for (d of dupeList(); track trackDupe(d)) {
          @let keep = kept(d);
          <div class="card mb-3 p-4" data-testid="dupe">
            <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              @for (x of [d.a, d.b]; track x.title.id; let k = $index) {
                <div class="flex min-w-0 items-center gap-2" [class.order-3]="k === 1">
                  @if (x.title.posterPath; as p) {
                    <img class="w-10 rounded" [src]="tmdb + 'w92' + p" alt="" />
                  }
                  <div class="min-w-0">
                    <div
                      class="truncate text-sm font-semibold"
                      [class.text-primary]="keep.id === x.title.id"
                    >
                      {{ x.title.displayTitle }}
                    </div>
                    <div class="text-muted-foreground text-xs">
                      {{ x.title.year }} · {{ t('ratings', { id: x.title.id, n: x.ratings }) }}
                    </div>
                  </div>
                </div>
              }
              <span class="text-muted-foreground order-2 text-lg" aria-hidden="true">⇄</span>
            </div>
            <div class="mt-3 flex flex-wrap items-center gap-2">
              <span class="text-muted-foreground flex-1 basis-full text-xs sm:basis-0">
                {{ t('why.' + d.why) }} · {{ t('keeps', { title: keep.displayTitle }) }}
              </span>
              <button hlmBtn size="sm" variant="ghost" type="button" (click)="swap(d)">
                {{ t('swap') }}
              </button>
              <button hlmBtn size="sm" variant="secondary" type="button" (click)="dismiss(d)">
                {{ t('notDupe') }}
              </button>
              <button hlmBtn size="sm" type="button" (click)="mergeDupe(d)">
                {{ t('merge') }}
              </button>
            </div>
          </div>
        } @empty {
          @if (!dupes.isLoading()) {
            <p class="text-muted-foreground text-sm">{{ t('noDupes') }}</p>
          }
        }
      </div>

      <div class="card p-5" data-testid="fix-match">
        <h2 class="font-semibold">{{ t('fix') }}</h2>
        <p class="text-muted-foreground mt-1 text-sm">{{ t('fixText') }}</p>
        <form class="mt-3 flex gap-2" (submit)="$event.preventDefault(); load()">
          <input
            class="input"
            inputmode="numeric"
            [placeholder]="t('titleId')"
            [attr.aria-label]="t('titleId')"
            [value]="titleId()"
            (input)="titleId.set($any($event.target).value)"
          />
          <button hlmBtn variant="secondary" type="submit" [disabled]="!idValue()">
            {{ t('load') }}
          </button>
        </form>
        @if (current(); as c) {
          <div class="mt-3 grid items-center gap-3 text-sm sm:grid-cols-[1fr_auto_1fr]">
            <div class="card flex gap-2 p-3">
              @if (c.poster) {
                <img class="w-10 rounded" [src]="tmdb + 'w92' + c.poster" alt="" />
              }
              <div>
                <div class="label">{{ t('now') }}</div>
                <b>{{ c.title }}</b>
                <div class="text-muted-foreground text-xs">{{ c.year }}</div>
              </div>
            </div>
            <span class="text-muted-foreground text-center" aria-hidden="true">→</span>
            <div class="card border-primary! p-3">
              <div class="label">{{ t('becomes') }}</div>
              <input
                class="input mt-1 py-1! text-sm!"
                inputmode="numeric"
                [placeholder]="t('tmdbId')"
                [attr.aria-label]="t('tmdbId')"
                [value]="tmdbId()"
                (input)="tmdbId.set($any($event.target).value)"
              />
            </div>
          </div>
          @if (taken(); as other) {
            <p class="text-bad mt-3 text-sm" data-testid="tmdb-taken">
              {{ t('taken', { title: other.displayTitle }) }}
            </p>
            <button hlmBtn size="sm" class="mt-2" type="button" (click)="mergeInto(other)">
              {{ t('mergeInto', { title: other.displayTitle }) }}
            </button>
          }
          @if (tmdbOff()) {
            <p class="text-bad mt-3 text-sm">{{ t('tmdbOff') }}</p>
          }
          <p class="text-muted-foreground mt-3 text-xs">{{ t('audit') }}</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button
              hlmBtn
              size="sm"
              type="button"
              [disabled]="!tmdbValue() || busy()"
              (click)="rematch()"
            >
              {{ t('rematch') }}
            </button>
            <button
              hlmBtn
              size="sm"
              variant="secondary"
              type="button"
              [disabled]="busy()"
              (click)="refresh()"
            >
              {{ t('refresh') }}
            </button>
          </div>
        }
      </div>
    </section>
  `,
})
export class TitlesSection {
  private readonly api = inject(Api);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly tmdb = TMDB;

  protected readonly dupes = resource({ loader: () => this.api.invoke(adminDuplicateTitles) });
  protected readonly dupeList = computed(() => valueOr(this.dupes, []));
  /** Pairs where you flipped which one stays (default: the one with more ratings). */
  private readonly swapped = signal<ReadonlySet<string>>(new Set());

  protected readonly titleId = signal('');
  protected readonly tmdbId = signal('');
  protected readonly current = signal<(TitleMeta & { id: number }) | null>(null);
  protected readonly taken = signal<TitleSummary | null>(null);
  protected readonly tmdbOff = signal(false);
  protected readonly busy = signal(false);
  protected readonly idValue = computed(() => this.number(this.titleId()));
  protected readonly tmdbValue = computed(() => this.number(this.tmdbId()));

  protected trackDupe(d: Duplicate): string {
    return key(d);
  }

  protected kept(d: Duplicate): TitleSummary {
    const byRatings = d.a.ratings >= d.b.ratings ? d.a : d.b;
    const other = byRatings === d.a ? d.b : d.a;
    return (this.swapped().has(key(d)) ? other : byRatings).title;
  }

  protected swap(d: Duplicate): void {
    this.swapped.update((s) => {
      const next = new Set(s);
      if (!next.delete(key(d))) next.add(key(d));
      return next;
    });
  }

  protected async dismiss(d: Duplicate): Promise<void> {
    await this.api.invoke(adminDismissDuplicate, { body: { a: d.a.title.id, b: d.b.title.id } });
    this.dupes.update((list) => list?.filter((x) => key(x) !== key(d)));
  }

  protected async mergeDupe(d: Duplicate): Promise<void> {
    const keep = this.kept(d);
    const drop = keep.id === d.a.title.id ? d.b.title : d.a.title;
    await this.merge(keep.id, drop.id);
    this.dupes.update((list) => list?.filter((x) => key(x) !== key(d)));
  }

  protected async load(): Promise<void> {
    const id = this.idValue();
    if (!id) return;
    this.taken.set(null);
    this.tmdbOff.set(false);
    const detail = await this.api
      .invoke(getTitle, { id }, apiContext({ inline: ['not_found'] }))
      .catch(() => null);
    this.current.set(detail ? { ...detail.title, id } : null);
  }

  protected async rematch(): Promise<void> {
    const c = this.current();
    const tmdbId = this.tmdbValue();
    if (!c || !tmdbId) return;
    await this.run(async () => {
      const t = await this.api.invoke(
        adminRematchTitle,
        { id: c.id, body: { tmdbId } },
        apiContext({ inline: ['conflict', 'service_unavailable'] }),
      );
      this.notifier.success(this.translate('rematched', { title: t.displayTitle, tmdb: t.tmdbId }));
      await this.load();
    });
  }

  protected async refresh(): Promise<void> {
    const c = this.current();
    if (!c) return;
    await this.run(async () => {
      const t = await this.api.invoke(
        adminRefreshTitle,
        { id: c.id },
        apiContext({ inline: ['service_unavailable'] }),
      );
      this.notifier.success(this.translate('refreshed', { title: t.displayTitle }));
      await this.load();
    });
  }

  /** The right TMDB film is already a title: keep that one, fold the wrong one into it. */
  protected async mergeInto(other: TitleSummary): Promise<void> {
    const c = this.current();
    if (!c) return;
    await this.merge(other.id, c.id);
    this.current.set(null);
    this.taken.set(null);
    this.titleId.set('');
    this.tmdbId.set('');
  }

  private async merge(keep: number, drop: number): Promise<void> {
    const res = await this.api.invoke(adminMergeTitles, { body: { keep, drop } });
    const n = Object.values(res.moved).reduce((sum, v) => sum + v, 0);
    this.notifier.success(this.translate('merged', { title: res.keep.displayTitle, n }));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.taken.set(null);
    this.tmdbOff.set(false);
    try {
      await action();
    } catch (error) {
      const problem = problemOf(error);
      if (problem?.reason === 'tmdb_taken') {
        const tmdbId = this.tmdbValue();
        this.taken.set(tmdbId ? await this.api.invoke(adminTitleByTmdb, { tmdbId }) : null);
      } else if (
        problem?.reason === 'tmdb_off' ||
        (error instanceof HttpErrorResponse && error.status === 503)
      ) {
        this.tmdbOff.set(true);
      } else {
        throw error;
      }
    } finally {
      this.busy.set(false);
    }
  }

  private number(value: string): number | null {
    const v = value.trim();
    return /^\d+$/.test(v) ? Number(v) : null;
  }

  private translate(key: string, params: Record<string, unknown>): string {
    return this.transloco.translate(`admin.titles.${key}`, params);
  }
}

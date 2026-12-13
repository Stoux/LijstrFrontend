import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBookmark, lucidePlay, lucideUsers } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { getWatchlist } from '../../core/api/fn/films/get-watchlist';
import type { UserRef, Watchlist, WatchlistRow } from '../../core/api/models';
import { CurrentGroup } from '../../core/auth/current-group';
import { Preload, preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { formatScore } from '../../shared/calc/scores';
import { Avatar } from '../../shared/ui/avatar';
import { A_YES, F_WANT } from '../data/film-records';
import { FilmStore } from '../data/film-store';
import { TitleWrites, myTitleOf, withState } from '../../shared/titles/title-writes';
import { TMDB } from '../list/cells';

export type WatchSort =
  'added' | 'old' | 'expected' | 'group' | 'seen' | 'runtime' | 'year' | 'title';

interface WatchCard {
  row: WatchlistRow;
  groupAvg: number | null;
  seenBy: number;
  alsoWant: UserRef[];
}

/**
 * Wil zien: your bookmarks, with "Verwacht" (what you'd probably give it). Logging a watch takes a
 * title off; the bookmark here takes it off at once, with undo.
 */
@Component({
  selector: 'app-watchlist-page',
  imports: [RouterLink, NgIcon, TranslocoDirective, Avatar],
  providers: [provideIcons({ lucideBookmark, lucidePlay, lucideUsers })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './watchlist-page.html',
})
export class WatchlistPage {
  private readonly preload = inject(Preload);
  private readonly store = inject(FilmStore);
  private readonly writes = inject(TitleWrites);
  private readonly group = inject(CurrentGroup);
  protected readonly tmdb = TMDB;
  protected readonly sorts: WatchSort[] = [
    'added',
    'old',
    'expected',
    'group',
    'seen',
    'runtime',
    'year',
    'title',
  ];

  protected readonly sort = signal<WatchSort>('added');
  protected readonly provider = signal<number | null>(null);
  protected readonly availableOnly = signal(false);
  protected readonly alsoOthers = signal(false);
  /** Taken off here (optimistic); a write putting `w` back brings it back. */
  private readonly removed = signal<ReadonlySet<number>>(new Set());

  protected readonly watchlist = resource({
    loader: () => this.preload.take(getWatchlist, {}),
  });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [getWatchlist, {}] as const);
  protected readonly data = computed(
    () => valueOr(this.watchlist, null as Watchlist | null) ?? this.first() ?? null,
  );
  protected readonly providers = computed(() => this.data()?.providers ?? {});
  protected readonly providerOptions = computed(() =>
    Object.values(this.providers()).sort((a, b) => a.name.localeCompare(b.name)),
  );

  private readonly cards = computed<WatchCard[]>(() => {
    const removed = this.removed();
    const byId = new Map(this.store.records().map((r) => [r.id, r]));
    const members = this.store.members();
    const viewer = this.store.viewerSlot();
    return (this.data()?.rows ?? [])
      .filter((row) => !removed.has(row.id))
      .map((row) => {
        const rec = byId.get(row.id);
        const alsoWant: UserRef[] = [];
        let seenBy = 0;
        if (rec) {
          members.forEach((m, slot) => {
            if (slot === viewer) return;
            if (rec.f[slot] & F_WANT) alsoWant.push(m);
            if (rec.a[slot] === A_YES) seenBy++;
          });
        }
        return { row, groupAvg: rec?.groupAvg ?? null, seenBy, alsoWant };
      });
  });

  protected readonly shown = computed(() => {
    const provider = this.provider();
    const list = this.cards().filter(
      (c) =>
        (provider === null || c.row.providers.includes(provider)) &&
        (!this.availableOnly() || c.row.providers.length > 0) &&
        (!this.alsoOthers() || c.alsoWant.length > 0),
    );
    const by: Record<WatchSort, (a: WatchCard, b: WatchCard) => number> = {
      added: (a, b) => b.row.since.localeCompare(a.row.since),
      old: (a, b) => a.row.since.localeCompare(b.row.since),
      expected: (a, b) => (b.row.expected ?? -1) - (a.row.expected ?? -1),
      group: (a, b) => (b.groupAvg ?? -1) - (a.groupAvg ?? -1),
      seen: (a, b) => b.seenBy - a.seenBy,
      runtime: (a, b) => (a.row.runtime ?? 999) - (b.row.runtime ?? 999),
      year: (a, b) => (b.row.year ?? 0) - (a.row.year ?? 0),
      title: (a, b) => a.row.title.localeCompare(b.row.title),
    };
    return list.sort((a, b) => by[this.sort()](a, b) || a.row.id - b.row.id);
  });

  constructor() {
    effect(() => {
      const slug = this.group.slug();
      if (slug) {
        untracked(() => void this.store.open(slug).catch(() => undefined));
      }
    });
    effect(() => {
      const change = this.writes.changed();
      if (change?.my.w && untracked(this.removed).has(change.titleId)) {
        untracked(() =>
          this.removed.update((s) => {
            const next = new Set(s);
            next.delete(change.titleId);
            return next;
          }),
        );
      }
    });
  }

  protected expected(value: number): string {
    return `~${formatScore(value)}`;
  }

  protected score(value: number): string {
    return formatScore(value);
  }

  protected async remove(row: WatchlistRow): Promise<void> {
    this.removed.update((s) => new Set(s).add(row.id));
    const previous = { ...myTitleOf(row.id, this.store.myOp(row.id)), w: true };
    const body = { w: false };
    const result = await this.writes.setState(row.id, body, withState(previous, body), previous);
    if (!result) {
      this.removed.update((s) => {
        const next = new Set(s);
        next.delete(row.id);
        return next;
      });
    }
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBookmark, lucideCheck, lucidePencil, lucidePlay, lucideX } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { getOutstanding } from '../../core/api/fn/films/get-outstanding';
import type { Answer, OpenEntry, OutstandingView, StateRequest } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { CurrentGroup } from '../../core/auth/current-group';
import { Preload, preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import type { ShowRec } from '../../series/data/show-records';
import { ShowStore } from '../../series/data/show-store';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import {
  A_NO,
  A_NONE,
  A_UNSURE,
  A_YES,
  F_NO_SCORE_OK,
  F_WANT,
  type FilmRec,
} from '../data/film-records';
import { FilmStore } from '../data/film-store';
import { TitleWrites, myTitleOf, withState } from '../../shared/titles/title-writes';
import { ImportHintLine } from '../../shared/ui/import-hint';
import { TMDB } from '../list/cells';
import { FocusMode } from './focus-mode';

export type Bucket = 'todo' | 'forYou' | 'noScore' | 'notSeen';
export type OpenSort = 'seen' | 'avg' | 'year' | 'title';

export const BUCKETS: Bucket[] = ['todo', 'forYou', 'noScore', 'notSeen'];

/** Dutch URL names of the buckets. */
const TABS: Record<string, Bucket> = {
  'voor-jou': 'forYou',
  cijfer: 'noScore',
  'niet-gezien': 'notSeen',
};

export interface OpenRow {
  entry: OpenEntry;
  rec: FilmRec;
}

interface ShowRow {
  entry: OpenEntry;
  rec: ShowRec;
}

/** Still open for this bucket, by your current op (so answers and undo move rows live). */
export function stillOpen(bucket: Bucket, rec: FilmRec, slot: number): boolean {
  const a = rec.a[slot];
  switch (bucket) {
    case 'todo':
    case 'forYou':
      return a === A_NONE;
    case 'noScore':
      return a === A_YES && !rec.s[slot] && !(rec.f[slot] & F_NO_SCORE_OK);
    case 'notSeen':
      return a === A_NO || a === A_UNSURE;
  }
}

/**
 * Openstaand: what your group saw and you didn't fill in, in four buckets. Rows answer in place
 * (optimistic, undo in the toast); ✓ opens the log flow, Eén voor één goes one title at a time.
 */
@Component({
  selector: 'app-outstanding-page',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports, FocusMode, ImportHintLine],
  providers: [provideIcons({ lucideBookmark, lucideCheck, lucidePencil, lucidePlay, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './outstanding-page.html',
})
export class OutstandingPage {
  /** `?focus=1` opens Eén voor één straight away (dashboard, sidebar). */
  readonly focus = input<string>();
  /** `?tab=cijfer|voor-jou|niet-gezien` opens that bucket (links from Home). */
  readonly tab = input<string>();
  /** `?soort=series`: the series the group saw and you didn't answer. */
  readonly soort = input<string>();

  private readonly router = inject(Router);
  private readonly auth = inject(Auth);
  protected readonly store = inject(FilmStore);
  private readonly shows = inject(ShowStore);
  protected readonly canShows = computed(() => this.auth.can('shows'));
  protected readonly kind = computed<'films' | 'series'>(() =>
    this.soort() === 'series' && this.canShows() ? 'series' : 'films',
  );
  private readonly writes = inject(TitleWrites);
  protected readonly group = inject(CurrentGroup);
  protected readonly tmdb = TMDB;
  protected readonly buckets = BUCKETS;

  protected readonly view = linkedSignal<Bucket>(() => TABS[this.tab() ?? ''] ?? 'todo');
  protected readonly sort = signal<OpenSort>('seen');
  protected readonly genre = signal<number | null>(null);
  protected readonly focusOpen = signal(false);

  private readonly preload = inject(Preload);
  protected readonly outstanding = resource({
    params: () => this.group.slug() ?? undefined,
    loader: ({ params }) => this.preload.take(getOutstanding, { slug: params }),
  });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => {
    const slug = this.group.slug();
    return slug ? ([getOutstanding, { slug }] as const) : null;
  });
  private readonly data = computed(
    () => valueOr(this.outstanding, null as OutstandingView | null) ?? this.first() ?? null,
  );
  private readonly pending = computed(() => this.outstanding.isLoading() && !this.first());

  private readonly byId = computed(() => new Map(this.store.records().map((r) => [r.id, r])));

  /**
   * Every bucket's rows that are still open, unsorted. Niet ingevuld / cijfer / niet gezien are
   * all "the group saw it" and differ only by your answer, so they share one pool and an answer
   * moves a title between them live; Voor jou is the server's own list.
   */
  protected readonly open = computed(() => {
    const data = this.data();
    const byId = this.byId();
    const slot = this.store.viewerSlot();
    const pool = new Map<number, OpenEntry>();
    for (const bucket of ['todo', 'noScore', 'notSeen'] as const) {
      for (const entry of data?.[bucket] ?? []) if (!pool.has(entry.id)) pool.set(entry.id, entry);
    }
    const result = {} as Record<Bucket, OpenRow[]>;
    for (const bucket of BUCKETS) {
      const entries = bucket === 'forYou' ? (data?.forYou ?? []) : [...pool.values()];
      result[bucket] = entries
        .map((entry) => ({ entry, rec: byId.get(entry.id) }))
        .filter((r): r is OpenRow => !!r.rec && slot >= 0 && stillOpen(bucket, r.rec, slot));
    }
    return result;
  });

  protected readonly counts = computed(() => {
    const open = this.open();
    return Object.fromEntries(BUCKETS.map((b) => [b, open[b].length])) as Record<Bucket, number>;
  });

  protected readonly rows = computed(() => {
    const genre = this.genre();
    const rows = this.open()[this.view()].filter(
      (r) => genre === null || r.rec.genres.includes(genre),
    );
    const by: Record<OpenSort, (a: OpenRow, b: OpenRow) => number> = {
      seen: (a, b) => b.entry.seenBy - a.entry.seenBy,
      avg: (a, b) => (b.entry.groupAvg ?? -1) - (a.entry.groupAvg ?? -1),
      year: (a, b) => (b.rec.year ?? 0) - (a.rec.year ?? 0),
      title: (a, b) => (a.rec.sortTitle < b.rec.sortTitle ? -1 : 1),
    };
    return rows.sort((a, b) => by[this.sort()](a, b) || a.rec.id - b.rec.id);
  });

  /**
   * Series tab: the server's list, still open by your current answer in the show list (nothing
   * answered, no progress), so answering moves a row off live. Most seen first.
   */
  protected readonly showRows = computed<ShowRow[]>(() => {
    const data = this.data();
    const slot = this.shows.viewerSlot();
    if (slot < 0) return [];
    return (data?.shows ?? [])
      .map((entry) => ({ entry, rec: this.shows.recordById(entry.id) }))
      .filter((r): r is ShowRow => !!r.rec && r.rec.a[slot] === A_NONE && !r.rec.p[slot])
      .sort((a, b) => b.entry.seenBy - a.entry.seenBy || a.rec.id - b.rec.id);
  });

  protected showWants(rec: ShowRec): boolean {
    const slot = this.shows.viewerSlot();
    return slot >= 0 && (rec.f[slot] & F_WANT) !== 0;
  }

  protected answerShow(rec: ShowRec, body: StateRequest): void {
    const previous = myTitleOf(rec.id, this.shows.myOp(rec.id));
    void this.writes.setState(rec.id, body, withState(previous, body), previous);
  }

  protected readonly genreOptions = computed(() =>
    Object.entries(this.store.genres())
      .map(([id, name]) => ({ id: Number(id), name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );
  protected readonly loading = computed(() =>
    this.kind() === 'series'
      ? this.pending() || (!this.shows.loaded() && !this.shows.failed())
      : // the queues need the whole list, not the first-paint head
        this.pending() || (!this.store.complete() && !this.store.failed()),
  );

  constructor() {
    effect(() => {
      const slug = this.group.slug();
      if (slug) {
        untracked(() => void this.store.open(slug).catch(() => undefined));
      }
    });
    effect(() => {
      const slug = this.group.slug();
      if (slug && this.canShows()) {
        untracked(() => void this.shows.open(slug, true).catch(() => undefined));
      }
    });
    effect(() => {
      if (this.focus() && this.store.complete() && this.data()) {
        untracked(() => this.focusOpen.set(true));
      }
    });
  }

  protected score(value: number | null | undefined): string {
    return formatScore(value);
  }

  protected color(value: number | null | undefined): string | null {
    return scoreColor(value);
  }

  protected genresOf(rec: FilmRec): string {
    const names = this.store.genres();
    return rec.genres
      .slice(0, 2)
      .map((id) => names[id])
      .filter(Boolean)
      .join(', ');
  }

  protected wants(rec: FilmRec): boolean {
    const slot = this.store.viewerSlot();
    return slot >= 0 && (rec.f[slot] & F_WANT) !== 0;
  }

  protected answer(rec: FilmRec, a: Answer): void {
    this.write(rec, { a });
  }

  protected toggleWant(rec: FilmRec): void {
    this.write(rec, { w: !this.wants(rec) });
  }

  protected leaveWithoutScore(rec: FilmRec): void {
    this.write(rec, { noScoreOk: true });
  }

  protected log(rec: FilmRec): void {
    void this.router.navigate(['/film', rec.id, 'loggen']);
  }

  protected closeFocus(): void {
    this.focusOpen.set(false);
    if (this.focus()) {
      void this.router.navigate([], { queryParams: { focus: null }, replaceUrl: true });
    }
  }

  private write(rec: FilmRec, body: StateRequest): void {
    const previous = myTitleOf(rec.id, this.store.myOp(rec.id));
    void this.writes.setState(rec.id, body, withState(previous, body), previous);
  }
}

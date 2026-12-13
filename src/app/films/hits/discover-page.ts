import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  resource,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { TitleHit } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { CurrentGroup } from '../../core/auth/current-group';
import { Preload, preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { ShowStore } from '../../series/data/show-store';
import { ShowListState } from '../../series/list/show-list-state';
import { A_YES } from '../../shared/data/member-ops';
import { FilmStore } from '../data/film-store';
import { FilmListState } from '../list/film-list-state';
import {
  TMDB_SHELVES,
  newFilmsCall,
  newShowsCall,
  shelfCall,
  shelfContext,
} from './discover.preload';
import { HitCard } from './hit-views';

/** TMDB shelves (`/discover/films`, films only for now), by name. */
type TmdbShelves = Record<(typeof TMDB_SHELVES)[number], TitleHit[]>;

const shelvesOf = (lists: readonly TitleHit[][]): TmdbShelves =>
  Object.fromEntries(TMDB_SHELVES.map((s, i) => [s, lists[i]])) as TmdbShelves;
/** Plus the shelves built here from the group's lists (films and series snapshots + overlays). */
export type Shelf = (typeof TMDB_SHELVES)[number] | 'reviewers' | 'group' | 'providers' | 'server';
const ORDER: readonly Shelf[] = ['reviewers', 'group', 'providers', ...TMDB_SHELVES, 'server'];

export type DiscoverKind = 'all' | 'films' | 'series';
const KINDS: readonly DiscoverKind[] = ['all', 'films', 'series'];

interface Item {
  hit: TitleHit;
  score?: number | null;
  /** "2 kijken nu": a count for the note under the title. */
  watching?: number;
}

interface ShelfView {
  key: Shelf;
  items: Item[];
}

/** How many a shelf shows before "Alles". */
const SHELF_SIZE = 12;
/** "Je reviewers vonden het top": their average from here (prototype: 7.8 films, 7.5 series). */
const TOP_FILM = 7.8;
const TOP_SHOW = 7.5;

/**
 * Ontdek: shelves of films and series. From the group's lists: what your reviewers loved and you
 * didn't see, series the group is watching now, what's new on an NL streaming service (Nieuw op
 * NL-diensten, from the API), what's on a server you may use. From TMDB:
 * trending, popular, upcoming, top (films; Verwacht where we know the title). Alles / Films /
 * Series filters every shelf (`?soort=`); "Alles" on a shelf opens it as a grid (`?shelf=`).
 */
@Component({
  selector: 'app-discover-page',
  imports: [RouterLink, TranslocoDirective, HitCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'films.discover'" class="px-4 pt-4 pb-12 lg:px-8 lg:pt-8">
      <div class="flex flex-wrap items-end gap-3">
        <!-- min-w-0 + wrap: a wider fallback font can't push the page wider than the screen -->
        <h1 class="h-display min-w-0 flex-1 text-4xl break-words lg:text-5xl">
          {{ full() ? t('shelf.' + full()) : t('title') }}
        </h1>
        @if (full()) {
          <a class="label shrink-0" routerLink="/ontdek" [queryParams]="kindParams()"
            >← {{ t('back') }}</a
          >
        }
      </div>
      @if (kinds().length > 1) {
        <div class="mt-3 flex gap-1.5" role="group" [attr.aria-label]="t('kindLabel')">
          @for (k of kinds(); track k) {
            <a
              class="chip"
              [class.chip-on]="kind() === k"
              [attr.aria-pressed]="kind() === k"
              routerLink="/ontdek"
              [queryParams]="{ soort: k === 'all' ? null : k, shelf: shelf() || null }"
              [attr.data-testid]="'kind-' + k"
              >{{ t('kind.' + k) }}</a
            >
          }
        </div>
      }

      @if (full(); as key) {
        <p class="text-muted-foreground mt-2 text-xs">{{ t('sub.' + key) }}</p>
        @if (itemsOf(key); as items) {
          @if (items.length) {
            <div
              class="mt-4 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8"
              data-testid="shelf-grid"
            >
              @for (i of items; track trackOf(i)) {
                <app-hit-card
                  [hit]="i.hit"
                  [score]="i.score ?? null"
                  [note]="noteOf(i, t)"
                  [markOnList]="!fromList(key)"
                />
              }
            </div>
          } @else {
            <p class="text-muted-foreground py-10 text-center text-sm">{{ t('emptyShelf') }}</p>
          }
        }
      } @else {
        @for (s of views(); track s.key) {
          <section class="mt-8" [attr.data-testid]="'shelf-' + s.key">
            <div class="mb-2 flex items-end justify-between gap-3">
              <div class="min-w-0">
                <h2 class="h-display text-2xl">{{ t('shelf.' + s.key) }}</h2>
                <div class="text-muted-foreground text-xs">{{ t('sub.' + s.key) }}</div>
              </div>
              @if (s.items.length > shelfSize) {
                <a
                  class="label shrink-0"
                  routerLink="/ontdek"
                  [queryParams]="{ shelf: s.key, soort: kind() === 'all' ? null : kind() }"
                >
                  {{ t('all', { n: s.items.length }) }}
                </a>
              }
            </div>
            <div
              class="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:scroll-px-0 lg:px-0"
            >
              @for (i of s.items.slice(0, shelfSize); track trackOf(i)) {
                <app-hit-card
                  class="w-28 shrink-0 snap-start lg:w-36"
                  [hit]="i.hit"
                  [score]="i.score ?? null"
                  [note]="noteOf(i, t)"
                  [markOnList]="!fromList(s.key)"
                />
              }
            </div>
          </section>
        }

        @if (showTmdb()) {
          @if (tmdbPending()) {
            <div class="mt-8 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6" aria-busy="true">
              @for (i of [1, 2, 3, 4, 5, 6]; track i) {
                <div class="skeleton aspect-[2/3]"></div>
              }
            </div>
          } @else if (tmdbOff()) {
            <p class="text-muted-foreground py-8 text-center text-sm" role="alert">
              {{ t('off') }}
            </p>
          } @else if (tmdb.error()) {
            <p class="text-muted-foreground py-8 text-center text-sm" role="alert">
              {{ t('failed') }}
            </p>
          }
        }
        @if (!views().length && !tmdbPending() && (!showTmdb() || tmdb.hasValue() || firstTmdb())) {
          <p class="text-muted-foreground py-10 text-center text-sm" data-testid="discover-empty">
            {{ t('empty') }}
          </p>
        }
      }
    </div>
  `,
})
export class DiscoverPage {
  readonly shelf = input<string>();
  readonly soort = input<string>();

  private readonly preload = inject(Preload);
  private readonly auth = inject(Auth);
  private readonly group = inject(CurrentGroup);
  private readonly films = inject(FilmStore);
  private readonly filmState = inject(FilmListState);
  private readonly shows = inject(ShowStore);
  private readonly showState = inject(ShowListState);
  protected readonly shelfSize = SHELF_SIZE;

  private readonly canFilms = computed(() => this.auth.can('movies'));
  private readonly canShows = computed(() => this.auth.can('shows'));

  protected readonly kinds = computed<readonly DiscoverKind[]>(() =>
    this.canFilms() && this.canShows() ? KINDS : [],
  );
  protected readonly kind = computed<DiscoverKind>(() => {
    const k = this.soort();
    if (k === 'films' && this.canFilms()) return 'films';
    if (k === 'series' && this.canShows()) return 'series';
    if (!this.canShows()) return 'films';
    if (!this.canFilms()) return 'series';
    return 'all';
  });
  protected readonly kindParams = computed(() => ({
    soort: this.kind() === 'all' ? null : this.kind(),
  }));
  private readonly wantFilms = computed(() => this.kind() !== 'series');
  private readonly wantShows = computed(() => this.kind() !== 'films');
  protected readonly showTmdb = computed(() => this.wantFilms());

  protected readonly full = computed<Shelf | null>(() => {
    const s = this.shelf();
    return (ORDER as readonly string[]).includes(s ?? '') ? (s as Shelf) : null;
  });

  protected readonly tmdb = resource({
    params: () => (this.wantFilms() ? true : undefined),
    loader: async () => {
      const lists = await Promise.all(
        TMDB_SHELVES.map((shelf) => this.preload.take(...shelfCall(shelf), shelfContext())),
      );
      return shelvesOf(lists);
    },
  });
  protected readonly tmdbPending = computed(() => this.tmdb.isLoading() && !this.firstTmdb());
  /** What the route preloaded (core/preload.ts), for the first render: all four or nothing. */
  protected readonly firstTmdb = computed(() => {
    if (!this.wantFilms()) return undefined;
    const lists = TMDB_SHELVES.map((shelf) => this.preload.peek(...shelfCall(shelf)));
    return lists.every((l) => l !== undefined) ? shelvesOf(lists as TitleHit[][]) : undefined;
  });

  /** Nieuw op NL-diensten (our catalog, no TMDB call): films, then series. */
  private readonly freshFilms = resource({
    params: () => (this.wantFilms() ? true : undefined),
    loader: () => this.preload.take(...newFilmsCall()),
  });
  private readonly freshShows = resource({
    params: () => (this.wantShows() ? true : undefined),
    loader: () => this.preload.take(...newShowsCall()),
  });
  private readonly firstFreshFilms = preloadedFor(() => (this.wantFilms() ? newFilmsCall() : null));
  private readonly firstFreshShows = preloadedFor(() => (this.wantShows() ? newShowsCall() : null));
  private readonly fresh = computed<Item[]>(() => {
    const films = this.wantFilms()
      ? (valueOr(this.freshFilms, null) ?? this.firstFreshFilms() ?? [])
      : [];
    const shows = this.wantShows()
      ? (valueOr(this.freshShows, null) ?? this.firstFreshShows() ?? [])
      : [];
    return [...films, ...shows].map((hit) => ({ hit }));
  });

  protected readonly tmdbOff = computed(() => {
    const error = this.tmdb.error();
    // a resource may wrap what the loader threw
    const http = error instanceof HttpErrorResponse ? error : error?.cause;
    return http instanceof HttpErrorResponse && http.status === 503;
  });

  constructor() {
    // the local shelves read the group's lists
    effect(() => {
      const slug = this.group.slug();
      if (!slug) return;
      untracked(() => {
        if (this.wantFilms()) void this.films.open(slug, true).catch(() => undefined);
        if (this.wantShows()) void this.shows.open(slug, true).catch(() => undefined);
      });
    });
  }

  private readonly groupIds = computed(() => {
    const id = this.group.group()?.id;
    return id === undefined ? [] : [id];
  });

  /** Unseen by you, your reviewers' average at the top end; best first. */
  private readonly reviewers = computed<Item[]>(() => {
    const items: Item[] = [];
    if (this.wantFilms()) {
      const me = this.films.viewerSlot();
      for (const r of this.films.records()) {
        if (me < 0 || r.a[me] === A_YES) continue;
        const avg = this.filmState.reviewersAverage(r);
        if (avg !== null && avg >= TOP_FILM) {
          items.push({ hit: this.hit(r, 'movie', this.films.myOp(r.id)), score: avg });
        }
      }
    }
    if (this.wantShows()) {
      const me = this.shows.viewerSlot();
      for (const r of this.shows.records()) {
        if (me < 0 || r.a[me] === A_YES || r.p[me]) continue;
        const avg = this.showState.reviewersAverage(r);
        if (avg !== null && avg >= TOP_SHOW) {
          items.push({ hit: this.hit(r, 'show', this.shows.myOp(r.id)), score: avg });
        }
      }
    }
    return items.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  });

  /** Series others are watching now and you didn't start; most watchers first. */
  private readonly watching = computed<Item[]>(() => {
    if (!this.wantShows()) return [];
    const me = this.shows.viewerSlot();
    const items: Item[] = [];
    for (const r of this.shows.records()) {
      if (me < 0 || r.p[me] || r.a[me] === A_YES) continue;
      const n = r.p.filter((p, slot) => slot !== me && p?.status === 'watching').length;
      if (n) items.push({ hit: this.hit(r, 'show', this.shows.myOp(r.id)), watching: n });
    }
    return items.sort((a, b) => (b.watching ?? 0) - (a.watching ?? 0));
  });

  /** On a server you may use, not seen by you yet. */
  private readonly onServer = computed<Item[]>(() => {
    const items: Item[] = [];
    if (this.wantFilms()) {
      const servers = this.films.overlay()?.servers ?? {};
      const me = this.films.viewerSlot();
      for (const id of Object.keys(servers)) {
        const r = this.films.recordById(Number(id));
        if (r && servers[id]?.length && (me < 0 || r.a[me] !== A_YES)) {
          items.push({ hit: this.hit(r, 'movie', this.films.myOp(r.id)) });
        }
      }
    }
    if (this.wantShows()) {
      const servers = this.shows.overlay()?.servers ?? {};
      for (const id of Object.keys(servers)) {
        const r = this.shows.recordById(Number(id));
        if (r && servers[id]?.length) {
          items.push({ hit: this.hit(r, 'show', this.shows.myOp(r.id)) });
        }
      }
    }
    return items;
  });

  private readonly lists = computed<Record<Shelf, Item[]>>(() => {
    const tmdb = this.wantFilms() ? (valueOr(this.tmdb, null) ?? this.firstTmdb() ?? null) : null;
    const fromTmdb = (key: (typeof TMDB_SHELVES)[number]) =>
      (tmdb?.[key] ?? []).map((hit) => ({ hit }));
    return {
      reviewers: this.reviewers(),
      group: this.watching(),
      providers: this.fresh(),
      trending: fromTmdb('trending'),
      popular: fromTmdb('popular'),
      upcoming: fromTmdb('upcoming'),
      top: fromTmdb('top'),
      server: this.onServer(),
    };
  });

  protected readonly views = computed<ShelfView[]>(() => {
    const lists = this.lists();
    return ORDER.map((key) => ({ key, items: lists[key] })).filter((s) => s.items.length);
  });

  protected itemsOf(key: Shelf): Item[] {
    return this.lists()[key];
  }

  /** Shelves made from the group's lists: everything on them is on the list already. */
  protected fromList(key: Shelf): boolean {
    return key === 'reviewers' || key === 'group' || key === 'providers' || key === 'server';
  }

  protected trackOf(i: Item): string {
    return `${i.hit.kind}:${i.hit.id ?? 't' + i.hit.tmdbId}`;
  }

  protected noteOf(i: Item, t: (key: string, params?: object) => string): string | null {
    if (i.hit.newOn) return t('newOn', { name: i.hit.newOn.name });
    return i.watching ? t('watchingNow', { n: i.watching }) : null;
  }

  private hit(
    r: { id: number; title: string; year: number | null; poster: string | null },
    kind: 'movie' | 'show',
    mine: TitleHit['mine'],
  ): TitleHit {
    return {
      id: r.id,
      kind,
      title: r.title,
      year: r.year,
      poster: r.poster,
      onGroupLists: this.groupIds(),
      mine,
    };
  }
}

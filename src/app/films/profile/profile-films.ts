import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { getProfileFilms } from '../../core/api/fn/films/get-profile-films';
import { getLists } from '../../core/api/fn/lists/get-lists';
import { getProfileShows } from '../../core/api/fn/series/get-profile-shows';
import type { ProfileFilmsView, ProfileShowsView } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { Language } from '../../core/i18n/i18n';
import { Preload, preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { profileContext, profileFilmsCall, profileShowsCall } from './profile.preload';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { TMDB } from '../list/cells';
import {
  type ProfileItem,
  type ProfileType,
  byRecent,
  filmItems,
  meanScore,
  showItems,
} from './profile-items';

export type ProfileTab = 'ratings' | 'reviews' | 'diary' | 'lists';
/** Favorieten: their best scored, four posters. */
const FAVOURITES = 4;
export type ProfileFilter = 'all' | 'scored' | 'seen';
export type ProfileSort = 'recent' | 'score' | 'title' | 'year';

const PAGE = 60;

interface DiaryItem {
  at: string;
  precision: string;
  partial: boolean;
  rewatch: boolean;
  kind: 'movie' | 'show';
  id: number;
  /** "S2E3" for a watched episode. */
  episode: string | null;
  title: ProfileItem | undefined;
}

interface DiaryMonth {
  key: string;
  label: string;
  items: DiaryItem[];
}

interface Tile {
  key: string;
  value: string | number;
  /** The "x met cijfer" line under Films. */
  scored?: number;
  color?: string | null;
}

/**
 * Someone's films and series (prototype profile.html): Alles / Films / Series, the numbers, then
 * Cijfers (one poster grid), Reviews and Dagboek, with "Nu aan het kijken" and Recent on the side.
 * Shows only what the viewer may see (the API filters); "% ingevuld" only for yourself and
 * co-members. Series only when both of you have them.
 */
@Component({
  selector: 'app-profile-films',
  imports: [RouterLink, TranslocoDirective, ShortDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './profile-films.html',
})
export class ProfileFilms {
  /** Empty until bound: the page reads [user] before its inputs are set. */
  readonly username = input('');
  readonly self = input(false);

  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly lang = inject(Language).current;
  protected readonly tmdb = TMDB;

  protected readonly type = signal<ProfileType>('all');
  protected readonly tab = signal<ProfileTab>('ratings');
  protected readonly filter = signal<ProfileFilter>('all');
  protected readonly sort = signal<ProfileSort>('recent');
  protected readonly shown = signal(PAGE);

  private readonly preload = inject(Preload);
  protected readonly loaded = resource({
    params: () => this.username() || undefined,
    loader: ({ params }) =>
      this.preload.take(getProfileFilms, { username: params }, profileContext()),
  });
  private readonly loadedShows = resource({
    params: () => (this.auth.can('shows') ? this.username() || undefined : undefined),
    loader: ({ params }) =>
      this.preload.take(getProfileShows, { username: params }, profileContext()),
  });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly firstFilms = preloadedFor(() =>
    this.username() ? profileFilmsCall(this.username()) : null,
  );
  private readonly firstShows = preloadedFor(() =>
    this.username() && this.auth.can('shows') ? profileShowsCall(this.username()) : null,
  );
  protected readonly data = computed(
    () => valueOr(this.loaded, null as ProfileFilmsView | null) ?? this.firstFilms() ?? null,
  );
  private readonly shows = computed(
    () => valueOr(this.loadedShows, null as ProfileShowsView | null) ?? this.firstShows() ?? null,
  );
  protected readonly stats = computed(() => this.data()?.stats ?? null);
  /** Who this is, from whichever view answered (the page header shows it). */
  readonly user = computed(() => this.data()?.user ?? this.shows()?.user ?? null);
  /** "82% eens met jou" on someone else's profile. */
  protected readonly match = computed(() => this.user()?.match?.pct ?? null);
  /** Spoiler reviews opened by a tap. */
  protected readonly revealed = signal<ReadonlySet<string>>(new Set());

  protected reveal(key: string): void {
    this.revealed.update((set) => new Set([...set, key]));
  }
  protected readonly notFound = computed(() => !!this.loaded.error());
  /** The Alles / Films / Series chips: only when they watch series too. */
  protected readonly hasShows = computed(() => (this.shows()?.shows.length ?? 0) > 0);

  private readonly films = computed(() => filmItems(this.data()?.titles ?? []));
  private readonly series = computed(() => showItems(this.shows()?.shows ?? []));
  protected readonly items = computed(() => {
    const type = this.hasShows() ? this.type() : 'movie';
    return [...(type === 'show' ? [] : this.films()), ...(type === 'movie' ? [] : this.series())];
  });

  protected readonly tiles = computed<Tile[]>(() => {
    const s = this.stats();
    const sh = this.shows()?.stats;
    if (!s) return [];
    const avg = (v: number | null) => ({
      value: v === null ? '–' : formatScore(v),
      color: scoreColor(v),
    });
    const films: Tile = { key: 'seen', value: s.seen, scored: s.scored };
    if (!this.hasShows() || !sh || this.type() === 'movie') {
      return [
        films,
        { key: 'reviews', value: s.reviews },
        { key: 'avg', ...avg(s.avg ?? null) },
        { key: 'diary', value: this.data()?.diary.length ?? 0 },
      ];
    }
    const episodes = { key: 'episodes', value: sh.episodes.toLocaleString(this.lang()) };
    if (this.type() === 'show') {
      return [
        { key: 'shows', value: sh.shows },
        episodes,
        { key: 'finished', value: sh.finished },
        { key: 'avg', ...avg(sh.avg ?? null) },
      ];
    }
    return [
      films,
      { key: 'shows', value: sh.shows },
      episodes,
      { key: 'avg', ...avg(meanScore(this.items())) },
    ];
  });

  protected readonly grid = computed(() => {
    const filter = this.filter();
    const list = this.items().filter((x) =>
      filter === 'scored' ? x.s !== null : filter === 'seen' ? x.seen : true,
    );
    const by: Record<ProfileSort, (a: ProfileItem, b: ProfileItem) => number> = {
      recent: byRecent,
      score: (a, b) => (b.s ?? -1) - (a.s ?? -1),
      title: (a, b) => a.title.localeCompare(b.title),
      year: (a, b) => (b.year ?? 0) - (a.year ?? 0),
    };
    return list.sort((a, b) => by[this.sort()](a, b) || a.id - b.id);
  });
  protected readonly page = computed(() => this.grid().slice(0, this.shown()));

  /** Lijsten only on your own profile: the API lists only yours (`GET /lists`). */
  protected readonly tabs = computed<ProfileTab[]>(() =>
    this.self() ? ['ratings', 'reviews', 'diary', 'lists'] : ['ratings', 'reviews', 'diary'],
  );
  /** Highest scores first, the most recent on a tie. */
  protected readonly favourites = computed(() =>
    this.items()
      .filter((x) => x.s !== null)
      .sort((a, b) => (b.s ?? 0) - (a.s ?? 0) || byRecent(a, b))
      .slice(0, FAVOURITES),
  );
  protected readonly lists = resource({
    params: () => (this.self() && this.tab() === 'lists' ? true : undefined),
    loader: () => this.api.invoke(getLists, {}),
  });
  protected readonly ownLists = computed(
    () => valueOr(this.lists, null)?.mine.filter((l) => !l.owner.group) ?? [],
  );
  protected readonly reviews = computed(() =>
    this.items()
      .filter((x) => x.review)
      .sort(byRecent),
  );
  protected readonly watching = computed(() =>
    this.series()
      .filter((x) => x.watching)
      .sort(byRecent)
      .slice(0, 4),
  );
  protected readonly recent = computed(() => [...this.items()].sort(byRecent).slice(0, 5));

  /** Film viewings and watched episodes per month, as Alles / Films / Series asks. */
  protected readonly diary = computed<DiaryMonth[]>(() => {
    const type = this.hasShows() ? this.type() : 'movie';
    const byKey = new Map(this.items().map((x) => [x.key, x]));
    const entries: DiaryItem[] = [
      ...(type === 'show' ? [] : (this.data()?.diary ?? [])).map((e) => ({
        at: e.at,
        precision: e.precision,
        partial: e.partial,
        rewatch: false,
        kind: 'movie' as const,
        id: e.id,
        episode: null,
        title: byKey.get(`m${e.id}`),
      })),
      ...(type === 'movie' ? [] : (this.shows()?.diary ?? [])).map((e) => ({
        at: e.at,
        precision: e.precision,
        partial: false,
        rewatch: e.rewatch,
        kind: 'show' as const,
        id: e.id,
        episode: `S${e.s}E${e.e}`,
        title: byKey.get(`s${e.id}`),
      })),
    ]
      .filter((e) => e.precision !== 'none')
      .sort((a, b) => b.at.localeCompare(a.at));
    const months = new Map<string, DiaryMonth>();
    const format = new Intl.DateTimeFormat(this.lang(), {
      month: 'long',
      year: 'numeric',
      timeZone: 'Europe/Amsterdam',
    });
    for (const e of entries) {
      const key = e.at.slice(0, 7);
      const month = months.get(key) ?? { key, label: format.format(new Date(e.at)), items: [] };
      month.items.push(e);
      months.set(key, month);
    }
    return [...months.values()];
  });

  protected link(x: ProfileItem): unknown[] {
    return [x.kind === 'show' ? '/series' : '/film', x.id];
  }

  protected setType(value: ProfileType): void {
    this.type.set(value);
    this.shown.set(PAGE);
  }

  protected setFilter(value: ProfileFilter): void {
    this.filter.set(value);
    this.shown.set(PAGE);
  }

  protected setSort(value: string): void {
    this.sort.set(value as ProfileSort);
    this.shown.set(PAGE);
  }

  protected more(): void {
    this.shown.update((n) => n + PAGE);
  }

  protected format(value: number): string {
    return formatScore(value);
  }

  protected color(value: number): string | null {
    return scoreColor(value);
  }
}

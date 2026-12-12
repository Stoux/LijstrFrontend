import type { UserRef } from '../src/app/core/api/models';
import type {
  GroupStats,
  PersonalStats,
  StatsPeriod,
  StatsType,
  TitleCard,
  YirYear,
  YirYears,
} from '../src/app/stats/data/stats-models';

export const NOT_STATS = Symbol('not-stats');

const film = (id: number, title: string, year: number): TitleCard => ({
  id,
  kind: 'movie',
  title,
  year,
  poster: null,
});
const show = (id: number, title: string, year: number): TitleCard => ({
  id,
  kind: 'show',
  title,
  year,
  poster: null,
});

// fictional titles only
export const STATS_TITLES = {
  harbour: film(501, 'Harbour Lights', 2026),
  glass: film(502, 'The Glass Orchard', 2025),
  quiet: film(503, 'Quiet Hours', 2026),
  dunes: film(504, 'Salt Dunes', 2024),
  north: film(505, 'Northbound', 1962),
  lantern: show(601, 'Lantern Street', 2023),
  copper: show(602, 'Copper Coast', 2025),
  ferry: show(603, 'Night Ferry', 2021),
};

const T = STATS_TITLES;

/** Numbers per period, so a period switch visibly changes the page. */
const SCALE: Record<StatsPeriod, number> = { '12m': 1, year: 0.85, all: 6 };

/** The M6 stats + Year in Review endpoints over a fixed, fictional year. */
export class StatsMock {
  /** Newest Year in Review state; `locked` = before 1 December. */
  newest: 'locked' | 'live' = 'live';

  constructor(private readonly people: UserRef[]) {}

  dispatch(method: string, path: string, query: URLSearchParams): unknown {
    if (method !== 'GET') return NOT_STATS;
    const period = (query.get('period') ?? '12m') as StatsPeriod;
    const type = (query.get('type') ?? 'all') as StatsType;
    if (path === '/me/stats') return this.personal(period, type);
    const group = path.match(/^\/groups\/([^/]+)\/stats$/);
    if (group) return this.group(type);
    if (path === '/me/yir') return this.years();
    const year = path.match(/^\/me\/yir\/(\d{4})$/);
    if (year) return this.year(Number(year[1]), query.get('group'));
    return NOT_STATS;
  }

  personal(period: StatsPeriod, type: StatsType): PersonalStats {
    const s = SCALE[period];
    const films = type === 'show' ? 0 : Math.round(48 * s);
    const episodes = type === 'movie' ? 0 : Math.round(210 * s);
    const months = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`);
    const keys =
      period === 'all' ? ['2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026'] : months;
    const others = this.people.slice(1);
    return {
      period,
      type,
      from: period === 'all' ? null : period === 'year' ? '2026-01-01' : '2025-12-12',
      to: '2026-12-12',
      kpis: {
        minutes: films * 115 + episodes * 45,
        films,
        filmsScored: Math.round(films * 0.85),
        rewatches: type === 'show' ? 0 : 3,
        shows: type === 'movie' ? 0 : Math.round(9 * Math.min(s, 3)),
        showsFinished: type === 'movie' ? 0 : 4,
        episodes,
        avg: type === 'show' ? 7.6 : 7.1,
        scored: Math.round((films + (type === 'movie' ? 0 : 9)) * 0.9),
      },
      buckets: keys.map((key, i) => {
        const f = type === 'show' ? 0 : (i % 5) + 2;
        const e = type === 'movie' ? 0 : ((i * 7) % 20) + 4;
        return { key, films: f, filmMinutes: f * 115, episodes: e, episodeMinutes: e * 45 };
      }),
      scoring: { avg: 7.1, n: Math.round(52 * s), dist: [0, 1, 1, 3, 5, 9, 14, 11, 6, 2] },
      genres: [
        { id: 18, name: 'Drama', n: Math.round(21 * s), avg: 7.4 },
        { id: 35, name: 'Komedie', n: Math.round(14 * s), avg: 6.8 },
        { id: 53, name: 'Thriller', n: Math.round(11 * s), avg: 7.0 },
        { id: 878, name: 'Sciencefiction', n: Math.round(8 * s), avg: 7.9 },
        { id: 99, name: 'Documentaire', n: Math.round(5 * s), avg: 8.1 },
        { id: 27, name: 'Horror', n: Math.round(3 * s), avg: 5.2 },
      ],
      records: {
        streak: { days: 23, from: '2026-03-02', to: '2026-03-24' },
        binge: type === 'movie' ? null : { show: T.lantern, n: 11, date: '2026-05-03' },
        rewatched: type === 'show' ? null : { title: T.harbour, n: 4 },
        strictest: { title: type === 'show' ? T.ferry : T.dunes, score: 3.6 },
        finished: 4,
        stopped: 1,
      },
      where: [
        { kind: 'other', connection: { id: 7, name: 'Thuisserver', ownerId: 2 }, n: 46, pct: 46 },
        { kind: 'netflix', n: 21, pct: 21 },
        { kind: 'cinema', n: 14, pct: 14 },
        { kind: 'prime', n: 7, pct: 7 },
        { kind: 'download', n: 6, pct: 6 },
        { kind: 'other', n: 6, pct: 6 },
      ],
      vsImdb: [
        { title: T.dunes, me: 3.6, imdb: 7.4, diff: -3.8 },
        { title: T.north, me: 9.2, imdb: 6.9, diff: 2.3 },
        { title: T.glass, me: 8.8, imdb: 7.0, diff: 1.8 },
        { title: T.quiet, me: 5.5, imdb: 7.1, diff: -1.6 },
        ...(type === 'movie' ? [] : [{ title: T.copper, me: 8.5, imdb: 7.2, diff: 1.3 }]),
      ],
      compare: others.map((user, i) => ({
        user,
        pct: i === others.length - 1 ? null : 81 - i * 9,
        n: 120 - i * 40,
      })),
    };
  }

  group(type: StatsType): GroupStats {
    const [robin, fleur, joris, lotte] = this.people;
    const members = [robin, fleur, joris, lotte].filter(Boolean);
    return {
      members: [
        { user: robin, avg: 7.1, n: 300 },
        { user: fleur, avg: 7.9, n: 260 },
        { user: joris, avg: 6.2, n: 410 },
        { user: lotte, avg: 7.4, n: 12 },
      ],
      overlap: {
        users: members,
        pct: [
          [null, 79, 58, null],
          [79, null, 51, null],
          [58, 51, null, null],
          [null, null, null, null],
        ],
      },
      watchers:
        type === 'movie'
          ? []
          : [
              { user: lotte, episodes: 612 },
              { user: robin, episodes: 420 },
              { user: fleur, episodes: 198 },
            ],
      divisive: [
        {
          title: T.dunes,
          scores: [
            { userId: robin.id, score: 3.6 },
            { userId: fleur.id, score: 9.5 },
            { userId: joris.id, score: 6.0 },
          ],
          min: 3.6,
          max: 9.5,
          avg: 6.4,
        },
      ],
      consensus: [
        { title: T.glass, avg: 8.6, spread: 0.6, n: 3 },
        { title: T.harbour, avg: 8.1, spread: 0.9, n: 4 },
      ],
      vsImdb: [
        { title: T.quiet, avg: 5.9, imdb: 7.1, diff: -1.2 },
        { title: T.north, avg: 8.4, imdb: 6.9, diff: 1.5 },
      ],
    };
  }

  years(): YirYears {
    return {
      years: [
        { year: 2026, state: this.newest },
        { year: 2025, state: 'frozen' },
        { year: 2019, state: 'frozen' },
      ],
    };
  }

  year(year: number, group: string | null): YirYear {
    const [robin, fleur, joris, lotte] = this.people;
    if (year === 2026 && this.newest === 'locked') {
      return {
        year,
        state: 'locked',
        oldLijstr: false,
        soFar: { films: 41, episodes: 180, minutes: 12700 },
        cards: [],
      };
    }
    const old = year < 2025;
    const groupPart = group
      ? {
          id: 1,
          name: 'De Lijstr OG',
          cards: [
            {
              key: 'groupTotals' as const,
              minutes: old ? null : 88800,
              titles: 512,
              watches: 1930,
              members: [robin, fleur, joris],
            },
            { key: 'groupFavourite' as const, title: T.glass, avg: 8.6, n: 3 },
            {
              key: 'groupDivisive' as const,
              title: T.dunes,
              low: { user: robin, score: 3.6 },
              high: { user: fleur, score: 9.5 },
            },
            {
              key: 'awards' as const,
              strictest: { user: joris, value: 6.1 },
              kindest: { user: fleur, value: 7.9 },
              mostFilms: { user: robin, value: 141 },
              binger: old ? null : { user: lotte, value: 612 },
            },
          ],
        }
      : null;
    if (old) {
      return {
        year,
        state: 'frozen',
        oldLijstr: true,
        cards: [
          { key: 'totals', minutes: null, films: 86, episodes: 0, scores: 86, reviews: 4 },
          { key: 'number1', title: T.north, score: 9.4, alsoTop: { user: fleur, score: 9.0 } },
          { key: 'letdown', title: T.dunes, score: 3.6, imdb: 7.4 },
        ],
        group: groupPart,
      };
    }
    return {
      year,
      state: year === 2026 ? 'live' : 'frozen',
      oldLijstr: false,
      cards: [
        { key: 'totals', minutes: 12700, films: 48, episodes: 210, scores: 52, reviews: 7 },
        { key: 'number1', title: T.glass, score: 9.3, alsoTop: { user: fleur, score: 8.8 } },
        { key: 'letdown', title: T.dunes, score: 3.6, imdb: 7.4 },
        {
          key: 'showOfYear',
          show: T.lantern,
          episodes: 64,
          progress: 'S4 · E2',
          score: 8.4,
          seasons: 5,
          total: 80,
        },
        {
          key: 'seriesNumbers',
          finished: 4,
          started: 7,
          stopped: 1,
          episodes: 210,
          finishedShows: [T.lantern, T.copper],
          stoppedShows: [T.ferry],
        },
        {
          key: 'twin',
          best: { user: fleur, pct: 79, n: 120 },
          worst: { user: joris, pct: 51, n: 90 },
        },
        { key: 'clash', title: T.quiet, me: 5.5, others: 8.2, n: 3 },
        {
          key: 'records',
          streak: { days: 23, month: 3 },
          busiest: { month: 10, films: 9 },
          perMonth: [3, 2, 5, 4, 2, 1, 4, 5, 6, 9, 5, 2],
        },
        {
          key: 'taste',
          genres: [
            { id: 18, name: 'Drama', pct: 38 },
            { id: 35, name: 'Komedie', pct: 21 },
            { id: 53, name: 'Thriller', pct: 15 },
            { id: 878, name: 'Sciencefiction', pct: 9 },
          ],
          oldest: { title: T.north, year: 1962 },
        },
      ],
      group: groupPart,
    };
  }
}

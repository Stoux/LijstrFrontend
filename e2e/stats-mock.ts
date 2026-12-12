import type {
  GroupStatsResponse,
  Period,
  PersonalStatsResponse,
  StatsType,
  TitleCard,
  UserRef,
  YirResponse,
  YirYear,
} from '../src/app/core/api/models';

export const NOT_STATS = Symbol('not-stats');

const card = (id: number, kind: 'MOVIE' | 'SHOW', title: string, year: number): TitleCard => ({
  id,
  kind,
  title,
  year,
  poster: null,
});

// fictional titles only
const TITLES: TitleCard[] = [
  card(501, 'MOVIE', 'Harbour Lights', 2026),
  card(502, 'MOVIE', 'The Glass Orchard', 2025),
  card(503, 'MOVIE', 'Quiet Hours', 2026),
  card(504, 'MOVIE', 'Salt Dunes', 2024),
  card(505, 'MOVIE', 'Northbound', 1962),
  card(601, 'SHOW', 'Lantern Street', 2023),
  card(602, 'SHOW', 'Copper Coast', 2025),
  card(603, 'SHOW', 'Night Ferry', 2021),
];
const HARBOUR = 501;
const GLASS = 502;
const QUIET = 503;
const DUNES = 504;
const NORTH = 505;
const LANTERN = 601;
const COPPER = 602;
const FERRY = 603;

/** Numbers per period, so a period switch visibly changes the page. */
const SCALE: Record<Period, number> = { '12m': 1, year: 0.85, all: 6 };

/** The M6 stats + Year in Review endpoints over a fixed, fictional year. */
export class StatsMock {
  /** Newest Year in Review state; `locked` = before 1 December. */
  newest: 'locked' | 'live' = 'live';

  private readonly titles = Object.fromEntries(TITLES.map((t) => [t.id, t]));
  private readonly users: Record<string, UserRef>;

  constructor(private readonly people: UserRef[]) {
    this.users = Object.fromEntries(people.map((u) => [u.id, u]));
  }

  dispatch(method: string, path: string, query: URLSearchParams): unknown {
    if (method !== 'GET') return NOT_STATS;
    const period = (query.get('period') ?? '12m') as Period;
    const type = (query.get('type') ?? 'all') as StatsType;
    if (path === '/me/stats') return this.personal(period, type);
    if (/^\/groups\/[^/]+\/stats$/.test(path)) return this.group(period, type);
    if (path === '/me/yir') return this.years();
    const year = path.match(/^\/me\/yir\/(\d{4})$/);
    if (year) return this.year(Number(year[1]), query.get('group'));
    return NOT_STATS;
  }

  personal(period: Period, type: StatsType): PersonalStatsResponse {
    const s = SCALE[period];
    const films = type === 'show' ? 0 : Math.round(48 * s);
    const episodes = type === 'movie' ? 0 : Math.round(210 * s);
    const months = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`);
    const years = ['2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026'];
    const others = this.people.slice(1);
    return {
      titles: this.titles,
      users: this.users,
      connections: { 7: { id: 7, name: 'Thuisserver', ownerId: 2 } },
      stats: {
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
        buckets: (period === 'all' ? years : months).map((key, i) => {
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
          { id: 27, name: 'Horror', n: Math.round(3 * s), avg: null },
        ],
        records: {
          streak: { days: 23, from: '2026-03-02', to: '2026-03-24' },
          binge: type === 'movie' ? null : { titleId: LANTERN, n: 11, date: '2026-05-03' },
          rewatched: type === 'show' ? null : { titleId: HARBOUR, n: 4 },
          strictest: { titleId: type === 'show' ? FERRY : DUNES, score: 3.6 },
          finished: 4,
          stopped: 1,
        },
        where: [
          { kind: 'other', connectionId: 7, n: 46, pct: 46 },
          { kind: 'netflix', n: 21, pct: 21 },
          { kind: 'cinema', n: 14, pct: 14 },
          { kind: 'prime', n: 7, pct: 7 },
          { kind: 'download', n: 6, pct: 6 },
          { kind: 'other', n: 6, pct: 6 },
        ],
        vsImdb: [
          { titleId: DUNES, me: 3.6, imdb: 7.4, diff: -3.8 },
          { titleId: NORTH, me: 9.2, imdb: 6.9, diff: 2.3 },
          { titleId: GLASS, me: 8.8, imdb: 7.0, diff: 1.8 },
          { titleId: QUIET, me: 5.5, imdb: 7.1, diff: -1.6 },
          ...(type === 'movie' ? [] : [{ titleId: COPPER, me: 8.5, imdb: 7.2, diff: 1.3 }]),
        ],
        compare: others.map((u, i) => ({
          userId: u.id,
          pct: i === others.length - 1 ? null : 81 - i * 9,
          n: 120 - i * 40,
        })),
      },
    };
  }

  group(period: Period, type: StatsType): GroupStatsResponse {
    const [robin, fleur, joris, lotte] = this.people.map((u) => u.id);
    return {
      groupId: 1,
      titles: this.titles,
      users: this.users,
      stats: {
        period,
        type,
        members: [
          { userId: joris, avg: 6.2, n: 410 },
          { userId: robin, avg: 7.1, n: 300 },
          { userId: lotte, avg: 7.4, n: 12 },
          { userId: fleur, avg: 7.9, n: 260 },
        ],
        overlap: {
          userIds: [robin, fleur, joris, lotte],
          // the API sends null for pairs with too few films in common
          pct: [
            [null, 79, 58, null],
            [79, null, 51, null],
            [58, 51, null, null],
            [null, null, null, null],
          ] as unknown as number[][],
        },
        watchers:
          type === 'movie'
            ? []
            : [
                { userId: lotte, episodes: 612 },
                { userId: robin, episodes: 420 },
                { userId: fleur, episodes: 198 },
              ],
        divisive: [
          {
            titleId: DUNES,
            scores: [
              { userId: robin, score: 3.6 },
              { userId: fleur, score: 9.5 },
              { userId: joris, score: 6.0 },
            ],
            min: 3.6,
            max: 9.5,
            avg: 6.4,
          },
        ],
        consensus: [
          { titleId: GLASS, avg: 8.6, spread: 0.6, n: 3 },
          { titleId: HARBOUR, avg: 8.1, spread: 0.9, n: 4 },
        ],
        vsImdb: [
          { titleId: QUIET, avg: 5.9, imdb: 7.1, diff: -1.2 },
          { titleId: NORTH, avg: 8.4, imdb: 6.9, diff: 1.5 },
        ],
      },
    };
  }

  years(): YirYear[] {
    return [
      { year: 2026, state: this.newest },
      { year: 2025, state: 'frozen' },
      { year: 2019, state: 'frozen' },
    ];
  }

  year(year: number, group: string | null): YirResponse {
    const [robin, fleur, joris, lotte] = this.people.map((u) => u.id);
    const base = { year, titles: this.titles, users: this.users };
    if (year === 2026 && this.newest === 'locked') {
      return {
        ...base,
        state: 'locked',
        oldLijstr: false,
        soFar: { films: 41, episodes: 180, minutes: 12700 },
        me: null,
        group: null,
      };
    }
    const old = year < 2025;
    const groupPart = group
      ? {
          id: 1,
          name: 'De Lijstr OG',
          cards: {
            totals: {
              minutes: old ? null : 88800,
              titles: 512,
              watches: 1930,
              memberIds: [robin, fleur, joris],
            },
            favourite: { titleId: GLASS, avg: 8.6, n: 3 },
            divisive: {
              titleId: DUNES,
              low: { userId: robin, score: 3.6 },
              high: { userId: fleur, score: 9.5 },
            },
            awards: {
              strictest: { userId: joris, value: 6.1 },
              kindest: { userId: fleur, value: 7.9 },
              mostFilms: { userId: robin, value: 141 },
              binger: old ? null : { userId: lotte, value: 612 },
            },
          },
        }
      : null;
    if (old) {
      return {
        ...base,
        state: 'frozen',
        oldLijstr: true,
        me: {
          totals: { minutes: null, films: 86, episodes: 0, scores: 86, reviews: 4 },
          number1: { titleId: NORTH, score: 9.4, alsoTop: { userId: fleur, score: 9.0 } },
          letdown: { titleId: DUNES, score: 3.6, imdb: 7.4 },
        },
        group: groupPart,
      };
    }
    return {
      ...base,
      state: year === 2026 ? 'live' : 'frozen',
      oldLijstr: false,
      me: {
        totals: { minutes: 12700, films: 48, episodes: 210, scores: 52, reviews: 7 },
        number1: { titleId: GLASS, score: 9.3, alsoTop: { userId: fleur, score: 8.8 } },
        letdown: { titleId: DUNES, score: 3.6, imdb: 7.4 },
        showOfYear: {
          titleId: LANTERN,
          episodes: 64,
          progress: 'S4 · E2',
          score: 8.4,
          seasons: 5,
          total: 80,
        },
        seriesNumbers: {
          finished: 4,
          started: 7,
          stopped: 1,
          episodes: 210,
          finishedShows: [LANTERN, COPPER],
          stoppedShows: [FERRY],
        },
        twin: {
          best: { userId: fleur, pct: 79, n: 120 },
          worst: { userId: joris, pct: 51, n: 90 },
        },
        clash: { titleId: QUIET, me: 5.5, others: 8.2, n: 3 },
        records: {
          streak: { days: 23, from: '2026-03-02', to: '2026-03-24' },
          busiestMonth: 10,
          busiestFilms: 9,
          perMonth: [3, 2, 5, 4, 2, 1, 4, 5, 6, 9, 5, 2],
        },
        taste: {
          genres: [
            { id: 18, name: 'Drama', pct: 38 },
            { id: 35, name: 'Komedie', pct: 21 },
            { id: 53, name: 'Thriller', pct: 15 },
            { id: 878, name: 'Sciencefiction', pct: 9 },
          ],
          oldest: { titleId: NORTH, year: 1962 },
        },
      },
      group: groupPart,
    };
  }
}

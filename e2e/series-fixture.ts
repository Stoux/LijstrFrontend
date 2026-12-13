import type {
  Answer,
  Bar,
  Ep,
  EpisodeDetail,
  EpisodeCell,
  EpisodeInfo,
  HeatRow,
  MyEpisode,
  MyShow,
  SeasonDetail,
  Progress,
  ScoreKind,
  SeasonInfo,
  SeriesOp,
  SeriesOverlay,
  SeriesRow,
  SeriesSnapshot,
  ShowDetail,
  ShowPerson,
  Tally,
  UserRef,
} from '../src/app/series/data/series-models';

type ShowRunStatus = 'returning' | 'ended' | 'canceled';

// Fictional shows and people only, from a seeded generator so screenshots stay put.
const EXTRA: [number, string, string][] = [
  [5, 'noor', 'Noor Visser'],
  [6, 'bram', 'Bram Kok'],
  [7, 'isa', 'Isa Peters'],
  [8, 'tim', 'Tim Mulder'],
];

/** Episode notes, fictional. */
const NOTES = [
  'Dit is waarom ik deze serie kijk.',
  'Wie schreef dit?',
  'Ik ben er klaar mee. Of toch niet.',
  'Beste aflevering van het seizoen tot nu toe.',
  'Hullen.',
];

const FIRST = ['De', 'Het', 'The', 'Night', 'Cold', 'Last', 'Silver', 'Hidden', 'Paper', 'Iron'];
const SECOND = [
  'Haven',
  'Kanaal',
  'Archive',
  'Signal',
  'Dunes',
  'Precinct',
  'Orchard',
  'Lantern',
  'Harbour',
  'Frontier',
  'Ledger',
  'Atlas',
];
const NETWORKS: Record<string, string> = {
  1: 'NPO 1',
  2: 'Netflix',
  3: 'HBO',
  4: 'Apple TV+',
  5: 'BBC One',
  6: 'Videoland',
};
const GENRES: Record<string, string> = {
  18: 'Drama',
  35: 'Komedie',
  80: 'Misdaad',
  10765: 'Sci-Fi & Fantasy',
  99: 'Documentaire',
};

export const TODAY = '2026-12-12';
/** Show ids start here, clear of the film fixture's title ids on the shared /titles routes. */
export const SERIES_BASE = 5000;
/** The 16-season long runner. */
export const LONG_SHOW = SERIES_BASE + 1;
const DAY = 86_400_000;
const todayMs = Date.parse(TODAY);
const isoDay = (daysAgo: number) => new Date(todayMs - daysAgo * DAY).toISOString().slice(0, 10);

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export interface Viewer {
  user: UserRef;
  /** Episodes seen, in order. */
  seen: number;
  stopped: boolean;
  seasonScores: (number | null)[];
  explicitSeasons: boolean[];
  seriesScore: number | null;
  seriesExplicit: boolean;
  review: string | null;
  lastAt: string;
}

export interface WorldShow {
  id: number;
  title: string;
  year: number;
  status: ShowRunStatus;
  networks: number[];
  genres: number[];
  /** Episodes per season, all aired except the last season of a running show. */
  episodes: number[];
  aired: number[];
  imdbSeasons: number[];
  imdb: number;
  viewers: Viewer[];
  comments: number;
  /** The viewer's answer when they have no progress (none / no / unsure). */
  answer?: Answer;
  /** Episodes seen in the viewer's rewatch run, null = no run. */
  run?: number | null;
  /** The viewer's own episode opinions after writes. */
  mineEps?: Map<number, EpisodeOpinion>;
}

const REVIEWS = [
  'Begint traag, maar vanaf seizoen twee zit het helemaal goed.',
  'Prachtig gefilmd. De muziek alleen al.',
  'Te lang uitgerekt, had na drie seizoenen klaar moeten zijn.',
  'Beste serie van het jaar, geen twijfel.',
];

export function members(base: UserRef[]): UserRef[] {
  return [
    ...base,
    ...EXTRA.map(([id, username, displayName]) => ({
      id,
      username,
      displayName,
      initials: displayName
        .split(' ')
        .map((w) => w[0])
        .join(''),
    })),
  ];
}

/** A seeded group of fictional shows; show 1 is the 16-season long runner. */
export function seriesWorld(people: UserRef[], count = 220): WorldShow[] {
  const rand = rng(7);
  const shows: WorldShow[] = [];
  for (let id = 1; id <= count; id++) {
    const seasonsN = id === 1 ? 16 : 1 + Math.floor(rand() * rand() * 9);
    const status: ShowRunStatus =
      id === 1 ? 'ended' : rand() < 0.45 ? 'returning' : rand() < 0.8 ? 'ended' : 'canceled';
    const episodes = Array.from({ length: seasonsN }, () => 6 + Math.floor(rand() * 18));
    const aired = episodes.map((n, i) =>
      status === 'returning' && i === seasonsN - 1 ? Math.floor(n / 2) : n,
    );
    const total = aired.reduce((a, b) => a + b, 0);
    const viewers: Viewer[] = [];
    for (const user of people) {
      // the viewer (Robin) watches most; others vary
      const p = user.id === 1 ? 0.55 : 0.3;
      if (id > 3 && rand() > p) continue;
      const finished = rand() < 0.45;
      const seen = id === 2 && user.id === 1 ? 0 : finished ? total : Math.floor(rand() * total);
      if (!seen && !(id === 2 && user.id === 1)) continue;
      const seasonScores = aired.map((_, i) => {
        const start = aired.slice(0, i).reduce((a, b) => a + b, 0);
        return seen > start && rand() < 0.6 ? r1(5 + rand() * 4.8) : null;
      });
      const explicitSeasons = seasonScores.map((s) => s != null && rand() < 0.4);
      const scored = seasonScores.filter((s): s is number => s != null);
      const seriesExplicit = rand() < 0.35;
      const seriesScore = seriesExplicit
        ? r1(5 + rand() * 4.8)
        : scored.length
          ? r1(scored.reduce((a, b) => a + b, 0) / scored.length)
          : null;
      viewers.push({
        user,
        seen,
        stopped: !finished && seen > 0 && rand() < 0.15,
        seasonScores,
        explicitSeasons,
        seriesScore,
        seriesExplicit,
        review: seriesScore != null && rand() < 0.3 ? REVIEWS[id % REVIEWS.length] : null,
        lastAt: isoDay(Math.floor(rand() * 500)) + 'T20:00:00Z',
      });
    }
    shows.push({
      id: SERIES_BASE + id,
      title:
        id === 1
          ? 'Lantern Precinct'
          : `${FIRST[id % FIRST.length]} ${SECOND[(id * 7) % SECOND.length]}${id > 60 ? ' ' + Math.ceil(id / 60) : ''}`,
      year: 1995 + (id % 31),
      status,
      networks: [1 + (id % 6)],
      genres: [Number(Object.keys(GENRES)[id % 5])],
      episodes,
      aired,
      imdbSeasons: aired.map(() => r1(6.5 + rand() * 2.8)),
      imdb: r1(6.5 + rand() * 2.8),
      viewers,
      comments: Math.floor(rand() * rand() * 20),
    });
  }
  return shows;
}

function epAt(show: WorldShow, index: number): Ep | null {
  let left = index;
  for (let s = 0; s < show.aired.length; s++) {
    if (left < show.aired[s])
      return { id: show.id * 10_000 + (s + 1) * 100 + left + 1, s: s + 1, e: left + 1 };
    left -= show.aired[s];
  }
  return null;
}

function progressOf(show: WorldShow, v: Viewer): Progress {
  const total = show.aired.reduce((a, b) => a + b, 0);
  const done = v.seen >= total;
  const last = v.seen ? epAt(show, v.seen - 1) : null;
  const pct = Math.round((100 * v.seen) / total);
  return {
    text: !v.seen ? null : done ? '✓' : `S${last?.s}E${last?.e}`,
    pct,
    tier: !v.seen ? 'none' : done ? 'done' : pct < 15 ? 'started' : 'pct',
    status: !v.seen
      ? null
      : v.stopped
        ? 'stopped'
        : done && show.status !== 'returning'
          ? 'finished'
          : 'watching',
    statusSet: v.stopped,
    seen: v.seen,
    aired: total,
    last,
    next: done || v.stopped ? null : epAt(show, v.seen),
    lastAt: v.lastAt,
  };
}

function seenPct(show: WorldShow, v: Viewer, season: number): number {
  const start = show.aired.slice(0, season).reduce((a, b) => a + b, 0);
  const n = show.aired[season];
  return n ? Math.round((100 * Math.max(0, Math.min(n, v.seen - start))) / n) : 0;
}

function kindOf(v: Viewer, season: number): ScoreKind {
  if (v.seasonScores[season] == null) return 0;
  return v.explicitSeasons[season] ? 1 : season % 3 === 2 ? 3 : 2;
}

function opOf(show: WorldShow, v: Viewer): SeriesOp {
  const bars: Bar[] = show.aired.map((_, i) => ({
    n: i + 1,
    p: seenPct(show, v, i),
    s: v.seasonScores[i],
    k: kindOf(v, i),
  }));
  const p = progressOf(show, v);
  return {
    u: v.user.id,
    a: 'yes',
    s: v.seriesScore,
    sx: v.seriesExplicit || null,
    r: !!v.review,
    d: v.lastAt.slice(0, 10),
    t: p.text,
    pct: p.pct,
    seen: p.seen,
    tier: p.tier,
    st: p.status,
    bars,
  };
}

export function seriesSnapshot(world: WorldShow[], people: UserRef[]): SeriesSnapshot {
  return {
    groupId: 1,
    version: 'v1',
    members: people,
    genres: GENRES,
    networks: Object.fromEntries(
      Object.entries(NETWORKS).map(([id, name]) => [id, { id: Number(id), name }]),
    ),
    rows: world.map((show): SeriesRow => {
      const scored = show.viewers.filter((v) => v.seriesScore != null);
      const nextSeason = show.aired.length;
      return {
        id: show.id,
        title: show.title,
        year: show.year,
        poster: null,
        imdb: show.imdb,
        status: show.status,
        networks: show.networks,
        genres: show.genres,
        seasons: show.aired.length,
        nextAir:
          show.status === 'returning'
            ? { s: nextSeason, e: show.aired[nextSeason - 1] + 1, at: '2026-12-20T20:00:00Z' }
            : null,
        addedAt: isoDay((show.id - SERIES_BASE) * 3),
        groupAvg: scored.length
          ? r1(scored.reduce((a, v) => a + (v.seriesScore ?? 0), 0) / scored.length)
          : null,
        groupN: scored.length,
        comments: show.comments,
        listed: true,
        ops: show.viewers.map((v) => opOf(show, v)),
      };
    }),
  };
}

export function seriesOverlay(pins: number[]): SeriesOverlay {
  return { version: 'v1', mine: {}, servers: {}, pins, upNext: 4, behind: 12 };
}

export function showDetail(show: WorldShow, viewerId: number | null): ShowDetail {
  const seasons: SeasonInfo[] = show.aired.map((aired, i) => ({
    n: i + 1,
    name: `Seizoen ${i + 1}`,
    airDate: `${show.year + i}-09-01`,
    episodes: show.episodes[i],
    aired,
    poster: null,
    imdb: show.imdbSeasons[i],
    tmdb: r1(show.imdbSeasons[i] - 0.3),
  }));
  const watching = show.viewers.filter((v) => v.seen > 0 || v.seriesScore != null);
  const heat: HeatRow[] = [
    ...watching.map((v) => ({
      u: v.user.id,
      cells: show.aired.map((_, i) => ({
        n: i + 1,
        score: v.seasonScores[i],
        k: kindOf(v, i),
        seenPct: seenPct(show, v, i),
        review: v.explicitSeasons[i] && i % 2 === 0,
      })),
    })),
    {
      u: null,
      cells: show.imdbSeasons.map((score, i) => ({
        n: i + 1,
        score,
        k: 1 as const,
        seenPct: 100,
        review: false,
      })),
    },
  ];
  const people: ShowPerson[] = show.viewers.map((v) => ({
    user: v.user,
    a: 'yes',
    w: false,
    s: v.seriesScore,
    sx: v.seriesExplicit,
    review: v.review,
    spoiler: false,
    progress: progressOf(show, v),
    replies: v.review ? 1 : 0,
    lastReplyAt: v.review ? isoDay(3) + 'T10:00:00Z' : null,
    ratingId: v.seriesScore != null ? show.id * 100 + v.user.id : null,
    reactions: v.review ? [{ emoji: '🔥', count: 1, mine: false }] : [],
    // explicit season scores, every other one with a few words
    seasons: show.aired.flatMap((_, i) =>
      v.explicitSeasons[i] && v.seasonScores[i] != null
        ? [
            {
              n: i + 1,
              s: v.seasonScores[i],
              review: i % 2 === 0 ? `Seizoen ${i + 1} bleef spannend tot het eind.` : null,
              spoiler: false,
              at: v.lastAt,
              replies: i === 0 ? 1 : 0,
              ratingId: show.id * 10_000 + v.user.id * 100 + i + 1,
              reactions: [],
            },
          ]
        : [],
    ),
  }));
  const mineV = show.viewers.find((v) => v.user.id === viewerId);
  const scored = show.viewers.filter((v) => v.seriesScore != null && v.user.id !== viewerId);
  const me = viewerId == null ? null : myShowOf(show, viewerId);
  return {
    title: {
      id: show.id,
      kind: 'show',
      title: show.title,
      originalTitle: show.title,
      year: show.year,
      overview:
        'Een fictieve serie voor de tests: een stad, een raadsel en veel te veel seizoenen om in één weekend te kijken.',
      poster: null,
      backdrop: null,
      imdb: show.imdb,
      imdbVotes: 12_000,
      runtime: 42,
      genres: show.genres.map((g) => GENRES[g]),
      cast: [{ personId: 1, tmdbId: 1, name: 'Ada Acteur', character: 'Inspecteur Vos' }],
      providers: [{ id: 8, name: 'Netflix', offer: 'flatrate' }],
      crew: [],
      videos: [],
    },
    status: show.status,
    networks: show.networks.map((id) => ({ id, name: NETWORKS[id] })),
    anthology: false,
    order: 'aired',
    group: { id: 1, slug: 'de-lijstr-og', name: 'De Lijstr OG' },
    lists: [],
    myLists: [],
    seasons,
    heat,
    people,
    totals: {
      mine: mineV?.seriesScore ?? null,
      groupAvg: scored.length
        ? r1(scored.reduce((a, v) => a + (v.seriesScore ?? 0), 0) / scored.length)
        : null,
      groupN: scored.length,
      imdb: show.imdb,
    },
    me,
  };
}

export const totalAired = (show: WorldShow) => show.aired.reduce((a, b) => a + b, 0);

/** Episode ids are `show × 10000 + season × 100 + episode`. */
export function episodeIndex(show: WorldShow, episodeId: number): number {
  const s = Math.floor((episodeId % 10_000) / 100);
  const e = episodeId % 100;
  return show.aired.slice(0, s - 1).reduce((a, b) => a + b, 0) + e - 1;
}

export function myShowOf(show: WorldShow, viewerId: number): MyShow {
  const mine = show.viewers.find((v) => v.user.id === viewerId);
  const aired = totalAired(show);
  const progress: Progress = mine
    ? progressOf(show, mine)
    : { text: null, pct: 0, tier: 'none', status: null, statusSet: false, seen: 0, aired };
  const run =
    show.run == null
      ? null
      : {
          id: 1,
          startedAt: `${TODAY}T10:00:00Z`,
          progress: {
            text: show.run
              ? `S${epAt(show, show.run - 1)?.s}E${epAt(show, show.run - 1)?.e}`
              : null,
            pct: Math.round((100 * show.run) / aired),
            tier: show.run ? ('pct' as const) : ('none' as const),
            status: 'watching' as const,
            statusSet: false,
            seen: show.run,
            aired,
            last: show.run ? epAt(show, show.run - 1) : null,
            next: epAt(show, show.run),
          },
        };
  return {
    titleId: show.id,
    a: mine ? 'yes' : (show.answer ?? 'none'),
    w: false,
    status: progress.status,
    statusSet: progress.statusSet,
    includeSpecials: false,
    progress,
    seasonStates: [],
    rating:
      mine?.seriesExplicit && mine.seriesScore != null
        ? {
            id: 1,
            at: mine.lastAt,
            s: mine.seriesScore,
            review: mine.review,
            spoiler: false,
            visibility: 'group',
          }
        : null,
    earlier: [],
    seasonRatings: [],
    run,
    upNext: progress.next ?? null,
  };
}

/** Marks the viewer's next episode (or the given one) seen, like the backend's check-in. */
export function checkIn(show: WorldShow, viewer: UserRef, episodeId: number, run: boolean) {
  const index = episodeIndex(show, episodeId);
  if (run) {
    show.run = index + 1;
    return { progress: myShowOf(show, viewer.id).run?.progress as Progress };
  }
  let mine = show.viewers.find((v) => v.user.id === viewer.id);
  if (!mine) {
    mine = {
      user: viewer,
      seen: 0,
      stopped: false,
      seasonScores: show.aired.map(() => null),
      explicitSeasons: show.aired.map(() => false),
      seriesScore: null,
      seriesExplicit: false,
      review: null,
      lastAt: `${TODAY}T20:00:00Z`,
    };
    show.viewers.unshift(mine);
  }
  mine.seen = Math.max(mine.seen, index + 1);
  mine.lastAt = `${TODAY}T20:00:00Z`;
  return { progress: progressOf(show, mine) };
}

const EP_NAMES = ['De val', 'Nachtdienst', 'Het archief', 'Oude bekenden', 'Laag water', 'Signaal'];
const RX = ['🔥', '😂', '😭', '🤯', '😱', '😴'];

/** A stable pseudo-random number per key, for episode opinions. */
function hash(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

export interface EpisodeOpinion {
  s: number | null;
  t: 1 | -1 | null;
  reactions: string[];
}

/** A viewer's take on one episode (your own ones live in `show.mineEps` after writes). */
export function opinionOf(show: WorldShow, v: Viewer, epId: number): EpisodeOpinion {
  const own = show.mineEps?.get(epId);
  if (own && v.user.id === 1) return own;
  const r = hash(`${v.user.id}:${epId}`);
  return {
    s: r < 0.25 ? r1(5 + hash(`s${v.user.id}:${epId}`) * 4.9) : null,
    t: r >= 0.25 && r < 0.45 ? 1 : r >= 0.45 && r < 0.52 ? -1 : null,
    reactions: r > 0.88 ? [RX[epId % RX.length]] : [],
  };
}

export function seasonDetail(show: WorldShow, n: number, viewerId: number | null): SeasonDetail {
  const start = show.aired.slice(0, n - 1).reduce((a, b) => a + b, 0);
  const episodes: EpisodeInfo[] = Array.from({ length: show.aired[n - 1] }, (_, i) => ({
    id: show.id * 10_000 + n * 100 + i + 1,
    s: n,
    e: i + 1,
    name: `${EP_NAMES[i % EP_NAMES.length]}${i >= EP_NAMES.length ? ' ' + (Math.floor(i / 6) + 1) : ''}`,
    overview: 'Iemand verdwijnt, iemand anders weet meer dan hij zegt.',
    airDate: `${show.year + n - 1}-09-${String(1 + (i % 28)).padStart(2, '0')}`,
    runtime: 42,
    still: null,
    imdb: r1(6.8 + hash(`imdb${show.id}:${n}:${i}`) * 2.6),
    votes: 1000,
    tmdb: r1(6.6 + hash(`tmdb${show.id}:${n}:${i}`) * 2.6),
  }));
  const seenBy = (v: Viewer, i: number) => v.seen > start + i;
  const cells = show.viewers
    .filter((v) => v.seen > start)
    .map((v) => ({
      u: v.user.id,
      rows: episodes.map((ep, i) => {
        const o = opinionOf(show, v, ep.id);
        const seen = seenBy(v, i);
        // now and then a note (their episode comment); every third one marked spoiler
        const noted = seen && (v.user.id + i) % 5 === 0;
        return {
          e: ep.e,
          seen,
          s: seen ? o.s : null,
          t: seen ? o.t : null,
          reactions: seen ? o.reactions : [],
          comment: noted,
          note: noted
            ? {
                commentId: 9000 + v.user.id * 100 + i,
                text: NOTES[(v.user.id * 3 + i) % NOTES.length],
                spoiler: i % 3 === 2,
              }
            : null,
        };
      }),
    }));
  const tally: Tally[] = episodes.map((ep, i) => {
    const votes = show.viewers.filter((v) => seenBy(v, i)).map((v) => opinionOf(show, v, ep.id));
    const scores = votes.filter((o) => o.s != null).map((o) => o.s as number);
    return {
      e: ep.e,
      up: votes.filter((o) => o.t === 1).length,
      down: votes.filter((o) => o.t === -1).length,
      avg: scores.length ? r1(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      n: scores.length,
      split: false,
      top: [],
    };
  });
  const me = show.viewers.find((v) => v.user.id === viewerId);
  const reviewer = show.viewers.find(
    (v) => v.user.id !== viewerId && v.seasonScores[n - 1] != null,
  );
  return {
    season: showDetail(show, viewerId).seasons[n - 1],
    episodes,
    people: show.viewers.filter((v) => v.seen > start).map((v) => v.user),
    cells,
    tally,
    reviews: reviewer
      ? [
          {
            user: reviewer.user,
            rating: {
              id: 50 + n,
              at: reviewer.lastAt,
              s: reviewer.seasonScores[n - 1],
              review: 'Rustig begin, maar vanaf de tweede helft keek ik er elke avond naar uit.',
              spoiler: false,
              visibility: 'group',
            },
          },
        ]
      : [],
    mine: me
      ? episodes.map((ep, i): EpisodeCell => {
          const o = opinionOf(show, me, ep.id);
          const seen = seenBy(me, i);
          return { e: ep.e, seen, s: o.s, t: o.t, reactions: o.reactions, comment: false };
        })
      : [],
  };
}

export function episodeDetail(
  show: WorldShow,
  episodeId: number,
  viewerId: number | null,
): EpisodeDetail {
  const s = Math.floor((episodeId % 10_000) / 100);
  const season = seasonDetail(show, s, viewerId);
  const ep = season.episodes.find((e) => e.id === episodeId) ?? season.episodes[0];
  const index = episodeIndex(show, episodeId);
  const people = show.viewers.map((v) => {
    const o = opinionOf(show, v, episodeId);
    const seen = v.seen > index;
    return {
      user: v.user,
      seen,
      s: seen ? o.s : null,
      t: seen ? o.t : null,
      reactions: seen ? o.reactions : [],
      comments: 0,
    };
  });
  const mine = season.mine?.find((m) => m.e === ep.e) ?? null;
  const none: EpisodeCell = { e: ep.e, seen: false, reactions: [], comment: false };
  return {
    showId: show.id,
    episode: { ...ep, s },
    people,
    tally: season.tally.find((t) => t.e === ep.e) as Tally,
    mine: viewerId == null ? null : (mine ?? none),
  };
}

/** Your opinion on one episode, as `PUT …/opinion` and the reaction calls write it. */
export function writeOpinion(
  show: WorldShow,
  viewerId: number,
  episodeId: number,
  change: { s?: number | null; t?: 1 | -1 | null; toggle?: string; on?: boolean },
): MyEpisode {
  show.mineEps ??= new Map();
  const viewer = show.viewers.find((v) => v.user.id === viewerId);
  const base = viewer
    ? opinionOf(show, viewer, episodeId)
    : { s: null, t: null, reactions: [] as string[] };
  const next: EpisodeOpinion = { ...base, ...show.mineEps.get(episodeId) };
  if ('s' in change) next.s = change.s ?? null;
  if ('t' in change) next.t = change.t ?? null;
  if (change.toggle) {
    next.reactions = change.on
      ? [...new Set([...next.reactions, change.toggle])]
      : next.reactions.filter((r) => r !== change.toggle);
  }
  show.mineEps.set(episodeId, next);
  const seen = !!viewer && viewer.seen > episodeIndex(show, episodeId);
  return { id: episodeId, seen, ...next };
}

import type {
  DiaryEntry,
  FilmOverlay,
  ProfileFilmsView,
  ProfileTitle,
  FilmRow,
  FilmSnapshot,
  TitleHit,
  MyTitle,
  Op,
  OpenEntry,
  OutstandingView,
  PersonOpinion,
  TitleDetail,
  UserRef,
  Watchlist,
  WatchlistRow,
} from '../src/app/core/api/models';
import { generateFixture } from '../src/app/dev/vlist-spike/fixture';

// Fictional people only: the mock's users first (robin is id 1, the viewer), then four more.
const EXTRA: [number, string, string][] = [
  [5, 'noor', 'Noor Visser'],
  [6, 'bram', 'Bram Kok'],
  [7, 'isa', 'Isa Peters'],
  [8, 'tim', 'Tim Mulder'],
];

const ANSWER = ['none', 'yes', 'no', 'unsure'] as const;
const DAY = 86_400_000;
const iso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

/**
 * A group snapshot in the API's shape from the spike's seeded generator: fictional titles,
 * no posters (no network in tests), activity relative to the fixed spike "today".
 */
export function filmSnapshot(members: UserRef[], titles = 240): FilmSnapshot {
  const all = [
    ...members,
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
  const fixture = generateFixture({ titles, members: all.length, seed: 11 });
  const genres = { 18: 'Drama', 35: 'Komedie', 28: 'Actie', 27: 'Horror', 878: 'Sciencefiction' };
  const genreIds = Object.keys(genres).map(Number);
  return {
    groupId: 1,
    version: 'v1',
    members: all,
    people: { 1001: 'Ada Regisseur', 1002: 'Ben Acteur', 1003: 'Cor Actrice' },
    genres,
    providers: { 8: { id: 8, name: 'Netflix', logo: null } },
    rows: fixture.titles.map(([id, title, year, imdb, mc, comments, scores, flags, days]) => {
      const ops: Op[] = [];
      scores.forEach((s, slot) => {
        const f = flags[slot];
        if (!s && !f) return;
        ops.push({
          u: all[slot].id,
          a: s ? 'yes' : ANSWER[f & 3],
          s: s ? s / 10 : null,
          w: !s && (f & 4) !== 0,
          r: (f & 8) !== 0,
          d: days[slot] ? iso(days[slot]) : null,
        });
      });
      const scored = ops.filter((o) => o.s != null).map((o) => o.s as number);
      const addedAt = iso(fixture.today - (titles - id) * 3);
      return {
        id,
        title,
        year,
        poster: null,
        runtime: 90 + (id % 60),
        imdb: imdb / 10,
        imdbVotes: 1000 * id,
        mc: mc || null,
        genres: [genreIds[id % genreIds.length]],
        providers: id % 7 === 0 ? [8] : [],
        people: [1001 + (id % 3)],
        addedAt,
        // like the server: the newest day of the add and anyone's answer
        activity: [addedAt, ...ops.map((o) => o.d ?? '')].sort().at(-1)!.slice(0, 10),
        addedBy: null,
        groupAvg: scored.length
          ? Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10
          : null,
        groupN: scored.length,
        comments,
        ops,
      };
    }),
  };
}

export function filmOverlay(snapshot: FilmSnapshot, viewerId: number, pins: number[]): FilmOverlay {
  const total = snapshot.rows.length;
  const open = snapshot.rows.filter((r) => !r.ops.some((o) => o.u === viewerId)).length;
  const pct = Math.floor((100 * (total - open)) / total);
  return {
    version: snapshot.version,
    mine: Object.fromEntries(
      snapshot.rows.flatMap((r) => r.ops.filter((o) => o.u === viewerId).map((o) => [r.id, o])),
    ),
    pins,
    open: { todo: open, forYou: 0, noScore: 0, notSeen: 0 },
    filled: { pct, open, total, low: pct < 80, behind: open >= 5, showBehind: open >= 20 },
  };
}

/** Someone's films view from the snapshot; "% ingevuld" only for yourself. */
export function profileFilmsOf(
  snapshot: FilmSnapshot,
  userId: number,
  self: boolean,
): ProfileFilmsView {
  const titles: ProfileTitle[] = [];
  const diary: DiaryEntry[] = [];
  for (const row of snapshot.rows) {
    const op = row.ops.find((o) => o.u === userId);
    if (!op || op.a === 'none') continue;
    titles.push({
      id: row.id,
      title: row.title,
      year: row.year,
      a: op.a,
      s: op.s ?? null,
      r: !!op.r,
      // fictional review text; every other one marked as a spoiler
      review: op.r ? `Over ${row.title}: mooi gefilmd, het einde bleef hangen.` : null,
      spoiler: op.r ? row.id % 2 === 0 : null,
      d: op.d ?? null,
    });
    if (op.a === 'yes' && op.d) {
      diary.push({ id: row.id, at: `${op.d}T20:00:00Z`, precision: 'day', partial: false });
    }
  }
  const scored = titles.filter((x) => x.s != null);
  const open = snapshot.rows.length - titles.length;
  const pct = Math.floor((100 * titles.length) / snapshot.rows.length);
  return {
    stats: {
      seen: titles.filter((x) => x.a === 'yes').length,
      scored: scored.length,
      reviews: titles.filter((x) => x.r).length,
      avg: scored.length
        ? Math.round((scored.reduce((n, x) => n + (x.s as number), 0) / scored.length) * 10) / 10
        : null,
      filled: self
        ? {
            pct,
            open,
            total: snapshot.rows.length,
            low: pct < 80,
            behind: open >= 5,
            showBehind: open >= 20,
          }
        : null,
    },
    user: {
      user: snapshot.members.find((u) => u.id === userId) ?? snapshot.members[0],
      profilePublic: userId !== 3,
      filled: self ? pct : null,
    },
    titles,
    diary,
  };
}

/** Fictional TMDB titles we don't have yet. */
export const TMDB_FILMS: { tmdbId: number; title: string; year: number }[] = [
  { tmdbId: 9001, title: 'Paper Lantern', year: 2024 },
  { tmdbId: 9002, title: 'Paper Moon Rising', year: 2019 },
  { tmdbId: 9003, title: 'Lantern Bay', year: 2025 },
  { tmdbId: 9004, title: 'The Quiet Orbit', year: 2026 },
];

export function tmdbHit(film: (typeof TMDB_FILMS)[number]): TitleHit {
  return {
    tmdbId: film.tmdbId,
    kind: 'movie',
    title: film.title,
    year: film.year,
    onGroupLists: [],
  };
}

/** A snapshot row as a hit: ours, with your op and the group lists it's on. */
export function localHit(row: FilmRow, viewerId: number, onList: boolean): TitleHit {
  return {
    id: row.id,
    kind: 'movie',
    title: row.title,
    year: row.year,
    imdb: row.imdb,
    onGroupLists: onList ? [1] : [],
    mine: row.ops.find((o) => o.u === viewerId) ?? null,
    expected: row.groupAvg ?? null,
  };
}

/** Wil zien from the snapshot plus your writes so far; Verwacht is a made-up but stable number. */
export function watchlistOf(
  snapshot: FilmSnapshot,
  viewerId: number,
  writes: ReadonlyMap<number, MyTitle>,
): Watchlist {
  const rows: WatchlistRow[] = snapshot.rows
    .filter((r) => writes.get(r.id)?.w ?? !!r.ops.find((o) => o.u === viewerId)?.w)
    .map((r, i) => ({
      id: r.id,
      title: r.title,
      year: r.year,
      poster: null,
      runtime: r.runtime,
      imdb: r.imdb,
      genres: r.genres,
      providers: r.providers,
      since: new Date(Date.UTC(2026, 10, 30 - i)).toISOString(),
      expected: i % 4 === 3 ? null : Math.round((5.5 + ((r.id * 7) % 35) / 10) * 10) / 10,
    }));
  return { rows, genres: snapshot.genres, providers: snapshot.providers };
}

/** Openstaand from the snapshot: the same buckets the backend makes, disjoint. */
export function outstandingOf(snapshot: FilmSnapshot, viewerId: number): OutstandingView {
  // series come from the series world (the mock adds them)
  const view: OutstandingView = { todo: [], forYou: [], noScore: [], notSeen: [], shows: [] };
  for (const row of snapshot.rows) {
    const mine = row.ops.find((o) => o.u === viewerId);
    const seenBy = row.ops.filter((o) => o.u !== viewerId && o.a === 'yes').length;
    const entry: OpenEntry = {
      id: row.id,
      seenBy,
      groupAvg: row.groupAvg ?? null,
      playback: false,
    };
    const a = mine?.a ?? 'none';
    if (a === 'none' && mine?.w) view.forYou.push(entry);
    else if (a === 'none' && seenBy > 0) view.todo.push(entry);
    else if (a === 'yes' && mine?.s == null) view.noScore.push(entry);
    else if (a === 'no' || a === 'unsure') view.notSeen.push(entry);
  }
  return view;
}

const REVIEWS = [
  'Mooi gefilmd, alleen het einde had korter gekund.',
  'Tweede keer gezien en nu pas snap ik waarom iedereen erover begon. Het tempo klopt ineens.',
  'Niet mijn ding. Te lang, te weinig gebeurd.',
];

/** The viewer's state for a title, from the snapshot row. */
export function myTitleOf(snapshot: FilmSnapshot, titleId: number, viewerId: number): MyTitle {
  const op = snapshot.rows.find((r) => r.id === titleId)?.ops.find((o) => o.u === viewerId);
  return {
    titleId,
    a: op?.a ?? 'none',
    w: !!op?.w,
    noScoreOk: false,
    rating:
      op?.s != null
        ? {
            id: titleId * 100 + viewerId,
            s: op.s,
            spoiler: false,
            visibility: 'group',
            at: `${op.d ?? '2026-01-01'}T20:00:00Z`,
            review: op.r ? REVIEWS[titleId % REVIEWS.length] : null,
          }
        : null,
    earlier: [],
    watches: [],
  };
}

/** A title page in the API's shape, everything fictional and built from the snapshot row. */
export function titleDetail(
  snapshot: FilmSnapshot,
  titleId: number,
  viewerId: number,
  me: MyTitle,
  onList: boolean,
): TitleDetail | null {
  const row = snapshot.rows.find((r) => r.id === titleId);
  if (!row) {
    return null;
  }
  const users = new Map(snapshot.members.map((m) => [m.id, m]));
  const people: PersonOpinion[] = row.ops
    .filter((o) => o.u !== viewerId && users.has(o.u))
    .map((o, i) => ({
      user: users.get(o.u)!,
      a: o.a,
      w: !!o.w,
      s: o.s ?? null,
      review: o.r && o.s != null ? REVIEWS[(titleId + i) % REVIEWS.length] : null,
      spoiler: false,
      at: o.d ? `${o.d}T20:00:00Z` : null,
      replies: i === 0 ? 1 : 0,
      earlier: [],
    }))
    .sort((a, b) => (b.s ?? -1) - (a.s ?? -1));
  return {
    title: {
      id: row.id,
      kind: 'movie',
      title: row.title,
      originalTitle: row.title,
      year: row.year,
      runtime: row.runtime,
      poster: null,
      backdrop: null,
      overview:
        'Een verzonnen film voor de tests: niemand heeft hem ooit gemaakt, iedereen heeft er een mening over.',
      genres: ['Drama'],
      imdb: row.imdb,
      imdbVotes: row.imdbVotes,
      mc: row.mc,
      rt: 81,
      certification: '12',
      releaseDate: `${row.year}-03-14`,
      providers: [{ id: 8, name: 'Netflix', logo: null, offer: 'flatrate' }],
      cast: [
        { personId: 1, tmdbId: 1002, name: 'Ben Acteur', character: 'De hoofdrol', profile: null },
      ],
      crew: [{ personId: 2, tmdbId: 1001, name: 'Ada Regisseur', job: 'Director', profile: null }],
      videos: [],
    },
    group: { id: 1, slug: 'de-lijstr-og', name: 'De Lijstr OG' },
    lists: [{ group: { id: 1, slug: 'de-lijstr-og', name: 'De Lijstr OG' }, onList }],
    totals: {
      groupAvg: row.groupAvg,
      groupN: row.groupN,
      imdb: row.imdb,
      mine: me.rating?.s ?? null,
    },
    me,
    people,
  };
}

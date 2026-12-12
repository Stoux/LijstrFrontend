import type { FilmOverlay, FilmSnapshot, Op, UserRef } from '../src/app/core/api/models';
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
        addedAt: iso(fixture.today - (titles - id) * 3),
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
    mine: [],
    pins,
    open: { todo: open, forYou: 0, noScore: 0, notSeen: 0 },
    filled: { pct, open, total, low: pct < 80, behind: open >= 5, showBehind: open >= 20 },
  };
}

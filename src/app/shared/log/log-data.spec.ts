import type { ShowDetail, UserRef } from '../../core/api/models';
import { optionalNumber, showLogData } from './log-data';

const user = (id: number): UserRef => ({
  id,
  username: `u${id}`,
  displayName: `Persoon ${id}`,
  initials: 'P',
});

const progress = { pct: 0, seen: 0, aired: 10, tier: 'none', statusSet: false } as const;

function detail(): ShowDetail {
  return {
    title: {
      id: 9,
      kind: 'show',
      title: 'Fictieve Serie',
      originalTitle: 'Fictieve Serie',
      genres: [],
      cast: [],
      crew: [],
      providers: [],
      videos: [],
    },
    anthology: false,
    networks: [],
    order: 'aired',
    lists: [],
    seasons: [],
    totals: { groupN: 0 },
    heat: [
      {
        u: 1,
        cells: [
          { n: 1, score: 7.4, k: 2, seenPct: 100, review: false },
          { n: 2, score: 8, k: 1, seenPct: 100, review: false },
        ],
      },
      { u: 2, cells: [{ n: 1, score: 6, k: 1, seenPct: 100, review: false }] },
      { u: 3, cells: [{ n: 1, score: 9, k: 3, seenPct: 30, review: false }] },
      { u: null, cells: [{ n: 1, score: 8.1, k: 1, seenPct: 100, review: false }] },
    ],
    people: [1, 2, 3].map((id) => ({
      user: user(id),
      a: 'yes',
      w: false,
      sx: id === 2,
      s: id === 1 ? 7.6 : id === 2 ? 8.2 : null,
      spoiler: false,
      replies: 0,
      reactions: [],
      seasons: [],
      reactions: [],
      progress,
    })),
    me: {
      titleId: 9,
      a: 'yes',
      w: false,
      statusSet: false,
      includeSpecials: false,
      progress,
      seasonStates: [],
      earlier: [],
      seasonRatings: [
        {
          n: 2,
          rating: { id: 5, at: '2026-12-01T20:00:00Z', s: 8, spoiler: false, visibility: 'group' },
          earlier: [],
        },
      ],
    },
  };
}

describe('series log data', () => {
  it('rates the series: others with a score, your calculated one while not explicit', () => {
    const d = showLogData(detail(), null, 1);
    expect(d.me?.rating).toBeUndefined();
    expect(d.calculated).toBe(7.6);
    expect(d.people.map((p) => p.user.id)).toEqual([2, 3]);
  });

  it('rates one season: own season rating, explicit season scores of others only', () => {
    const one = showLogData(detail(), 1, 1);
    expect(one.me?.rating).toBeNull();
    expect(one.calculated).toBe(7.4);
    expect(one.people).toEqual([{ user: user(2), s: 6 }]);

    const two = showLogData(detail(), 2, 1);
    expect(two.me?.rating?.s).toBe(8);
    expect(two.calculated).toBeNull();
  });

  it('reads ?s=', () => {
    expect(optionalNumber('3')).toBe(3);
    expect(optionalNumber(undefined)).toBeUndefined();
    expect(optionalNumber('x')).toBeUndefined();
  });
});

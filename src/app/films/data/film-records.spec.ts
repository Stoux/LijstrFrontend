import type { FilmRow, FilmSnapshot, MyTitle } from '../../core/api/models';
import { A_NO, A_YES, F_REVIEW, F_WANT, hydrateFilms, opAt, opOf, withOp } from './film-records';

const member = (id: number, displayName: string) => ({
  id,
  username: displayName.toLowerCase(),
  displayName,
  initials: displayName[0],
});

const row = (id: number, title: string, ops: FilmRow['ops']): FilmRow => ({
  id,
  title,
  genres: [],
  providers: [],
  people: [],
  addedAt: '2026-01-01T10:00:00Z',
  activity: '2026-01-01',
  groupN: 0,
  comments: 0,
  ops,
});

const snapshot: FilmSnapshot = {
  groupId: 1,
  version: 'v',
  members: [member(10, 'Anna'), member(20, 'Bert')],
  people: {},
  genres: {},
  providers: {},
  rows: [
    row(1, 'The Quiet Garden', [
      { u: 10, a: 'yes', s: 7.3, r: true, d: '2026-12-01' },
      { u: 20, a: 'no' },
    ]),
    row(2, 'Één Zomer', [{ u: 20, a: 'none', w: true }]),
    row(3, '1917', [{ u: 99, a: 'yes', s: 9 }]),
  ],
};

describe('film records', () => {
  const { records, slotOf, viewerSlot } = hydrateFilms(snapshot, 20);

  it('packs ops per member slot', () => {
    const [garden] = records;
    expect(viewerSlot).toBe(1);
    expect(slotOf.get(10)).toBe(0);
    expect(garden.a[0]).toBe(A_YES);
    expect(garden.s[0]).toBe(73);
    expect(garden.f[0] & F_REVIEW).toBe(F_REVIEW);
    expect(garden.a[1]).toBe(A_NO);
    expect(records[1].f[1] & F_WANT).toBe(F_WANT);
  });

  it('ignores ops of people outside the members', () => {
    expect([...records[2].s]).toEqual([0, 0]);
  });

  it('sorts without articles and buckets accents and digits', () => {
    expect(records[0].sortTitle).toBe('quiet garden');
    expect(records[0].letter).toBe('Q');
    expect(records[1].letter).toBe('E');
    expect(records[2].letter).toBe('#');
  });

  it('round-trips an op and patches a copy', () => {
    const op = opAt(records[0], 0, 10);
    expect(op).toEqual({
      u: 10,
      a: 'yes',
      s: 7.3,
      w: false,
      r: true,
      noScoreOk: false,
      d: '2026-12-01',
    });

    const my = { titleId: 1, a: 'yes', w: false, noScoreOk: false, rating: { s: 8.5 } } as MyTitle;
    const patched = withOp(records[0], 1, opOf(my, 20));
    expect(patched.s[1]).toBe(85);
    expect(records[0].s[1]).toBe(0);
    expect(patched).not.toBe(records[0]);
  });
});

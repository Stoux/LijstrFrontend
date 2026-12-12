import type { ProfileShow, ProfileTitle } from '../../core/api/models';
import { byRecent, filmItems, meanScore, showItems } from './profile-items';

const film = (id: number, s: number | null, d: string): ProfileTitle => ({
  id,
  title: `Film ${id}`,
  a: 'yes',
  s,
  d,
});

const show = (id: number, s: number | null, done: boolean): ProfileShow => ({
  id,
  title: `Serie ${id}`,
  op: {
    u: 1,
    a: 'yes',
    s,
    sx: s !== null ? true : null,
    d: '2026-12-10',
    t: done ? '✓' : 'S2E5',
    pct: done ? 100 : 40,
    seen: done ? 20 : 8,
    tier: done ? 'done' : 'pct',
    st: done ? 'finished' : 'watching',
    bars: [],
  },
});

describe('profile items', () => {
  it('films and series in one shape', () => {
    const [f] = filmItems([film(1, 7.5, '2026-12-01')]);
    expect(f).toMatchObject({ key: 'm1', kind: 'movie', s: 7.5, seen: true, progress: null });
    const [watching, done] = showItems([show(2, null, false), show(3, 8, true)]);
    expect(watching).toMatchObject({ key: 's2', kind: 'show', progress: 'S2E5', watching: true });
    expect(done).toMatchObject({ progress: '✓', watching: false, explicit: true, s: 8 });
  });

  it('averages scores over both, newest first', () => {
    const items = [
      ...filmItems([film(1, 7, '2026-12-01'), film(4, null, '2026-12-11')]),
      ...showItems([show(3, 8, true)]),
    ];
    expect(meanScore(items)).toBe(7.5);
    expect(meanScore([])).toBeNull();
    expect(items.sort(byRecent).map((x) => x.key)).toEqual(['m4', 's3', 'm1']);
  });
});

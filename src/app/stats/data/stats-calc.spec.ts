import type { UserRef } from '../../core/api/models';
import {
  bucketView,
  diffPct,
  extremes,
  formatCount,
  hoursOf,
  maxHours,
  monthName,
  stripPct,
} from './stats-calc';

const user = (id: number): UserRef => ({
  id,
  username: 'u' + id,
  displayName: 'U' + id,
  initials: 'U',
});

describe('stats calc', () => {
  it('rounds minutes to hours, never 0 for some watching', () => {
    expect(hoursOf(0)).toBe(0);
    expect(hoursOf(20)).toBe(1);
    expect(hoursOf(115 * 3)).toBe(6);
  });

  it('labels month buckets and year buckets', () => {
    const month = bucketView(
      { key: '2026-03', films: 2, filmMinutes: 230, episodes: 4, episodeMinutes: 180 },
      'nl',
    );
    expect(month).toMatchObject({ short: 'mrt', label: 'mrt 2026', filmHours: 4, showHours: 3 });
    const year = bucketView(
      { key: '2019', films: 0, filmMinutes: 0, episodes: 10, episodeMinutes: 450 },
      'en',
    );
    expect(year).toMatchObject({ short: "'19", label: '2019', filmHours: 0 });
    expect(monthName(5, 'en', 'long')).toBe('May');
  });

  it('scales bars to the chosen type only', () => {
    const buckets = [
      bucketView(
        { key: '2026-01', films: 1, filmMinutes: 600, episodes: 1, episodeMinutes: 120 },
        'nl',
      ),
      bucketView(
        { key: '2026-02', films: 0, filmMinutes: 0, episodes: 9, episodeMinutes: 900 },
        'nl',
      ),
    ];
    expect(maxHours(buckets, 'all')).toBe(15);
    expect(maxHours(buckets, 'movie')).toBe(10);
    expect(maxHours(buckets, 'show')).toBe(15);
    expect(maxHours([], 'all')).toBe(1);
  });

  it('picks strictest and kindest among members with 20+ scores', () => {
    const picked = extremes([
      { user: user(1), avg: 7.1, n: 300 },
      { user: user(2), avg: 9.5, n: 12 },
      { user: user(3), avg: 6.2, n: 40 },
      { user: user(4), avg: null, n: 0 },
      { user: user(5), avg: 7.9, n: 20 },
    ]);
    expect(picked?.strictest.user.id).toBe(3);
    expect(picked?.kindest.user.id).toBe(5);
    expect(extremes([{ user: user(1), avg: 7, n: 50 }])).toBeNull();
  });

  it('places and sizes bars within their track', () => {
    expect(stripPct(4)).toBe(0);
    expect(stripPct(7)).toBe(50);
    expect(stripPct(9.8)).toBe(100);
    expect(diffPct(-1, 4)).toBe(25);
    expect(diffPct(6, 4)).toBe(100);
  });

  it('formats counts per language', () => {
    expect(formatCount(1260, 'nl')).toBe('1.260');
    expect(formatCount(1260, 'en')).toBe('1,260');
  });
});

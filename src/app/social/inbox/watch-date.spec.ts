import { watchDate } from './watch-date';

describe('watchDate', () => {
  // 23:30 UTC on Friday is Saturday in Amsterdam
  const at = '2026-11-13T23:30:00Z';

  it('shows the day for exact and day watches, in Amsterdam time', () => {
    expect(watchDate(at, 'exact', 'nl')).toBe('za 14 nov');
    expect(watchDate(at, 'day', 'nl')).toBe('za 14 nov');
  });

  it('keeps month and year watches vague', () => {
    expect(watchDate(at, 'month', 'nl')).toBe('nov 2026');
    expect(watchDate(at, 'year', 'nl')).toBe('2026');
  });

  it('shows nothing for undated or broken input', () => {
    expect(watchDate(at, 'none', 'nl')).toBeNull();
    expect(watchDate('nope', 'day', 'nl')).toBeNull();
  });
});

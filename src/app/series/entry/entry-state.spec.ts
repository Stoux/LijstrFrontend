import {
  type EntrySeason,
  airYears,
  fill,
  knownEpisodes,
  statesOf,
  summaryOf,
  tvUntil,
  uptoEpisode,
  uptoMatch,
  uptoSeason,
  watchCase,
} from './entry-state';

const seasons: EntrySeason[] = [
  { n: 1, eps: 6, year: 2005 },
  { n: 2, eps: 22, year: 2005 },
  { n: 3, eps: 23, year: 2006 },
  { n: 4, eps: 14, year: 2008 },
];

describe('series entry (stappen)', () => {
  it('fills up to a season or an episode', () => {
    expect(uptoSeason(seasons, 2)).toEqual({ 1: 'all', 2: 'all', 3: 'none', 4: 'none' });
    expect(uptoEpisode(seasons, 3, 7)).toEqual({ 1: 'all', 2: 'all', 3: 7, 4: 'none' });
    // the last episode of a season is the whole season
    expect(uptoEpisode(seasons, 3, 23)[3]).toBe('all');
  });

  it('caps "op tv" at the year you last watched', () => {
    expect(tvUntil(seasons, null)).toEqual(fill(seasons, 'unsure'));
    expect(tvUntil(seasons, 2006)).toEqual({ 1: 'unsure', 2: 'unsure', 3: 'unsure', 4: 'none' });
    expect(tvUntil(seasons, 2007)[4]).toBe('none');
    expect(tvUntil(seasons, 1990)).toEqual({ 1: 'unsure', 2: 'none', 3: 'none', 4: 'none' });
    expect(airYears(seasons)).toEqual([2005, 2006, 2007, 2008]);
    expect(airYears([])).toEqual([]);
  });

  it('recognises "t/m S{n}" after manual changes', () => {
    expect(uptoMatch(seasons, uptoSeason(seasons, 3))).toBe(3);
    expect(uptoMatch(seasons, { 1: 'all', 2: 'some', 3: 'none', 4: 'none' })).toBeNull();
    expect(uptoMatch(seasons, fill(seasons, 'none'))).toBeNull();
  });

  it('asks "kijk je nog?" only when unclear', () => {
    expect(watchCase(seasons, fill(seasons, 'all'), false)).toBe('done');
    expect(watchCase(seasons, fill(seasons, 'all'), true)).toBe('caughtup');
    expect(watchCase(seasons, uptoEpisode(seasons, 3, 7), false)).toBe('epask');
    expect(watchCase(seasons, uptoSeason(seasons, 2), false)).toBe('ask');
    expect(watchCase(seasons, fill(seasons, 'unsure'), true)).toBe('none');
    expect(watchCase(seasons, { 1: 'none', 2: 'none', 3: 'none', 4: 'all' }, true)).toBe('done');
  });

  it('writes the season states for the API', () => {
    expect(statesOf(seasons, { 1: 'all', 2: 'some', 3: 7, 4: 'none' })).toEqual([
      { n: 1, state: 'all' },
      { n: 2, state: 'some' },
      { n: 3, state: 'upto', upto: 7 },
      { n: 4, state: 'none' },
    ]);
  });

  it('sums it up in one line', () => {
    expect(summaryOf(seasons, fill(seasons, 'none'))).toEqual({ key: 'nothing' });
    expect(summaryOf(seasons, fill(seasons, 'all'))).toEqual({ key: 'all' });
    expect(summaryOf(seasons, uptoSeason(seasons, 2))).toEqual({ key: 'uptoSeason', n: 2 });
    expect(summaryOf(seasons, uptoEpisode(seasons, 3, 7))).toEqual({
      key: 'uptoEpisode',
      n: 3,
      e: 7,
    });
    expect(summaryOf(seasons, { 1: 'all', 2: 'some', 3: 'unsure', 4: 'none' })).toEqual({
      key: 'mixed',
      all: 1,
      some: 1,
      unsure: 1,
    });
    expect(knownEpisodes(seasons, uptoEpisode(seasons, 3, 7))).toBe(35);
  });
});

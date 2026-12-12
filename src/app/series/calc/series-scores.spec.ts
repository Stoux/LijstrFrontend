import {
  KIND_CALCULATED,
  KIND_EXPLICIT,
  KIND_NONE,
  KIND_TENTATIVE,
  KIND_THUMBS,
  isSplit,
  seasonScore,
  seriesScore,
  showsNumber,
  thumbColour,
} from './series-scores';

// Same cases as the backend's SeasonScoresTest.
describe('series scores', () => {
  it('lets explicit win, then 25 % of aired numbered, tentative under 40 %', () => {
    expect(seasonScore(6, [8, 9], 10)).toEqual({
      value: 6,
      kind: KIND_EXPLICIT,
      numbered: 2,
      aired: 10,
    });
    expect(seasonScore(null, [7, 8, 9], 10)).toEqual({
      value: 8,
      kind: KIND_TENTATIVE,
      numbered: 3,
      aired: 10,
    });
    expect(seasonScore(null, [7, 8, 9, 8], 10).kind).toBe(KIND_CALCULATED);
    expect(seasonScore(null, [7, 8], 10).kind).toBe(KIND_NONE);
    expect(seasonScore(null, [7], 1).kind).toBe(KIND_CALCULATED);
    expect(seasonScore(null, [7.25, 7.3], 2).value).toBe(7.3);
  });

  it('colours from three thumbs and never makes them a number', () => {
    expect(seasonScore(null, [], 10, 2, 1)).toEqual({
      value: 7,
      kind: KIND_THUMBS,
      numbered: 0,
      aired: 10,
    });
    expect(seasonScore(null, [], 10, 2).kind).toBe(KIND_NONE);
    expect(thumbColour(4, 0)).toBe(9);
    expect(showsNumber(KIND_THUMBS)).toBe(false);
    expect(showsNumber(KIND_TENTATIVE)).toBe(true);
  });

  it('takes the series score from explicit or the seasons with a real score', () => {
    const seasons = [
      { value: 8, kind: KIND_EXPLICIT },
      { value: 7, kind: KIND_TENTATIVE },
      { value: 9, kind: KIND_THUMBS },
      { value: null, kind: KIND_NONE },
    ] as const;
    expect(seriesScore(null, seasons)).toEqual({
      value: 7.5,
      kind: KIND_CALCULATED,
      numbered: 0,
      aired: 0,
    });
    expect(seriesScore(6.5, seasons).kind).toBe(KIND_EXPLICIT);
    expect(seriesScore(null, []).value).toBeNull();
  });

  it('calls it split when the smaller side is at least a third', () => {
    const split = [{ score: 8 }, { thumb: 1 as const }, { score: 5 }];
    const notSplit = [
      ...split,
      { score: 9 },
      { thumb: 1 as const },
      { score: 6.5, thumb: -1 as const },
    ];
    expect(isSplit(split)).toBe(true);
    expect(isSplit(notSplit)).toBe(false);
    expect(isSplit([{ score: 8 }])).toBe(false);
  });
});

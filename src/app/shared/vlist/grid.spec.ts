import { cardWidth, gridColumns, rowSlice } from './grid';

describe('grid', () => {
  it('fits as many cards as their minimum width allows', () => {
    // 390 px phone minus padding: three posters
    expect(gridColumns(358, 104, 12)).toBe(3);
    expect(gridColumns(1136, 128, 12)).toBe(8);
    expect(gridColumns(50, 104, 12)).toBe(1);
    expect(gridColumns(0, 104, 12)).toBe(1);
  });

  it('shares the width between the cards, minus the gaps', () => {
    expect(cardWidth(358, 3, 12)).toBeCloseTo(111.33, 2);
  });

  it('chunks titles into rows', () => {
    const titles = [1, 2, 3, 4, 5, 6, 7];
    expect(rowSlice(titles, 0, 3)).toEqual([1, 2, 3]);
    expect(rowSlice(titles, 2, 3)).toEqual([7]);
  });
});

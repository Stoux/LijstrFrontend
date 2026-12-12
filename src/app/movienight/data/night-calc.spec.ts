import { combos, membersOf, normalizeCode, ranked, regionLabels, toggle } from './night-calc';

describe('night calc', () => {
  it('tidies a typed code', () => {
    expect(normalizeCode(' kaas 42 ')).toBe('KAAS-42');
    expect(normalizeCode('Kaas--42')).toBe('KAAS-42');
    expect(normalizeCode('kaas_42')).toBe('KAAS-42');
  });

  it('ranks the final tally by yes votes, dropping titles nobody wanted', () => {
    expect(
      ranked([
        { titleId: 3, yes: [1] },
        { titleId: 1, yes: [] },
        { titleId: 2, yes: [1, 2, 3] },
        { titleId: 4, yes: [2] },
      ]).map((r) => r.titleId),
    ).toEqual([2, 3, 4]);
  });

  it('toggles a multi-select answer', () => {
    expect(toggle([28, 35], 35)).toEqual([28]);
    expect(toggle([28], 18)).toEqual([28, 18]);
  });

  it('labels every Venn region: 1, 3, 7 and 15 regions for 1 to 4 people', () => {
    expect([1, 2, 3, 4].map((n) => regionLabels(n).length)).toEqual([1, 3, 7, 15]);
    const four = regionLabels(4);
    expect(new Set(four.map((r) => r.mask)).size).toBe(15);
    expect(four.every((r) => r.x > 0 && r.x < 300 && r.y > 0 && r.y < 280)).toBe(true);
    // cached
    expect(regionLabels(4)).toBe(four);
  });

  it('lists the combinations with titles, biggest groups first', () => {
    expect(membersOf(0b101, 3)).toEqual([0, 2]);
    expect(combos({ 1: 4, 3: 2, 7: 1, 6: 0 }, 3)).toEqual([
      { mask: 7, n: 1, who: [0, 1, 2] },
      { mask: 3, n: 2, who: [0, 1] },
      { mask: 1, n: 4, who: [0] },
    ]);
  });
});

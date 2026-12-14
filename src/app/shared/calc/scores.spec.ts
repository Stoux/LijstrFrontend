import { average, delta, formatScore, hue, round1, scoreColor, verdictOf } from './scores';

// Hand-checked against the backend's Scores / Verdicts (BigDecimal HALF_UP on Double.toString).
describe('scores', () => {
  it('rounds half up on the decimal form, like BigDecimal.valueOf', () => {
    expect(round1(7.25)).toBe(7.3);
    expect(round1(0.15)).toBe(0.2);
    expect(round1(1.05)).toBe(1.1);
    expect(round1(7.24999)).toBe(7.2);
    expect(round1(-0.15)).toBe(-0.2);
    expect(round1(-0.04)).toBe(0);
    expect(round1(8)).toBe(8);
    expect(round1(1e-17)).toBe(0);
  });

  it('averages with n', () => {
    expect(average([7.3, 8.4, 6.0])).toEqual({ value: 7.2, n: 3 });
    expect(average([7.5, 8.0])).toEqual({ value: 7.8, n: 2 });
    expect(average([])).toBeNull();
  });

  it('subtracts mine from theirs', () => {
    expect(delta(8.1, 7.3)).toBe(0.8);
    expect(delta(7.3, 8.1)).toBe(-0.8);
    expect(delta(null, 7)).toBeNull();
  });

  it('interpolates the colour stops', () => {
    expect(hue(0)).toBe(18);
    expect(hue(5)).toBe(42);
    expect(hue(7.3)).toBe(110);
    expect(hue(10)).toBe(178);
    expect(hue(12)).toBe(178);
    expect(scoreColor(7.3)).toBe('oklch(0.68 0.16 110)');
    expect(scoreColor(null)).toBeNull();
    expect(formatScore(7)).toBe('7.0');
  });

  it('gives the verdict line', () => {
    expect(
      verdictOf(
        new Map([
          ['a', 8.5],
          ['b', 8.1],
        ]),
      ).kind,
    ).toBe('loved');
    expect(
      verdictOf(
        new Map([
          ['a', 7],
          ['b', 6.6],
        ]),
      ).kind,
    ).toBe('solid');
    expect(
      verdictOf(
        new Map([
          ['a', 5],
          ['b', 6],
        ]),
      ).kind,
    ).toBe('avoid');
    const split = verdictOf(
      new Map([
        ['a', 9],
        ['b', 5.5],
        ['c', 8.2],
      ]),
      7,
    );
    expect(split.kind).toBe('split');
    expect(split.fans).toEqual(['a', 'c']);
    expect(split.dislikers).toEqual(['b']);
    // 7 − 7.5667 = −0.5667 → −0.6
    expect(split.youVsThem).toBe(-0.6);
    expect(verdictOf(new Map()).kind).toBe('none');
  });

  it('splits from a spread of 3 and calls a 6 average solid', () => {
    const kind = (a: number, b: number) =>
      verdictOf(
        new Map([
          ['a', a],
          ['b', b],
        ]),
      ).kind;
    expect(kind(5, 8)).toBe('split');
    expect(kind(5.1, 8)).toBe('solid');
    expect(kind(5.8, 6.2)).toBe('solid');
    expect(kind(5.5, 6)).toBe('avoid');
  });
});

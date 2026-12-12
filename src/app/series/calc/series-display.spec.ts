import type { Progress } from '../data/series-models';
import {
  deltaText,
  epCode,
  heatView,
  hoursLeft,
  isCalculated,
  progressLine,
  seasonBarStyle,
  seriesHeat,
  tint,
} from './series-display';

const progress = (over: Partial<Progress>): Progress => ({
  text: 'S2E5',
  pct: 40,
  tier: 'pct',
  status: 'watching',
  statusSet: false,
  seen: 10,
  aired: 25,
  ...over,
});

describe('series display', () => {
  it('writes episode codes', () => {
    expect(epCode({ s: 2, e: 5 })).toBe('S2E5');
    expect(epCode(null)).toBe('');
  });

  it('shows a heat cell: fill = seen, number only for real scores, italics when calculated', () => {
    expect(heatView(null).empty).toBe(true);
    expect(heatView({ seenPct: 0, k: 0, review: false }).empty).toBe(true);

    const explicit = heatView({ score: 7.4, k: 1, seenPct: 100, review: true });
    expect(explicit).toMatchObject({
      fill: 100,
      text: '7.4',
      italic: false,
      dark: true,
      review: true,
    });
    expect(explicit.colour).toBe(tint(7.4));

    const tentative = heatView({ score: 6.12, k: 3, seenPct: 30, review: false });
    expect(tentative).toMatchObject({
      fill: 30,
      text: '~6.1',
      italic: true,
      dim: true,
      dark: false,
    });

    const thumbs = heatView({ score: 7, k: 4, seenPct: 60, review: false });
    expect(thumbs.text).toBe('');
    expect(thumbs.colour).toBe(tint(7));

    const seenOnly = heatView({ seenPct: 50, k: 0, review: false });
    expect(seenOnly.text).toBe('');
    expect(seenOnly.colour).toContain('color-mix');
    expect(seenOnly.dark).toBe(false);

    // a season score without tracked episodes (imported) fills the cell
    expect(heatView({ score: 8, k: 1, seenPct: 0, review: false }).fill).toBe(100);
  });

  it('makes series cells full, italic when calculated', () => {
    expect(seriesHeat(8.15, false)).toMatchObject({ text: '8.2', italic: true, fill: 100 });
    expect(seriesHeat(null, true).empty).toBe(true);
  });

  it('paints a season bar as one gradient with gaps', () => {
    const style = seasonBarStyle(
      [
        [100, 8, 1],
        [50, null, 0],
      ],
      [10, 10],
    );
    expect(style.background).toContain(`${tint(8, 0.7, 0.15)} 0% 50%`);
    expect(style.background).toContain('50% 75%');
    expect(style.background).toContain('transparent 75% 100%');
    expect(style.mask).toContain('calc(50% - .5px)');

    // equal widths when aired counts are unknown; no gaps past 12 seasons
    const many = seasonBarStyle(Array.from({ length: 15 }, () => [0, null, 0] as const));
    expect(many.mask).toBeNull();
    expect(seasonBarStyle([]).background).toBe('var(--surface-2)');
  });

  it('turns progress into a line', () => {
    expect(progressLine(null)).toEqual({ key: 'notStarted' });
    expect(progressLine(progress({ text: null, tier: 'none' }))).toEqual({ key: 'notStarted' });
    expect(progressLine(progress({ status: 'stopped' }))).toEqual({
      key: 'stoppedAt',
      text: 'S2E5',
    });
    expect(progressLine(progress({ tier: 'done', text: '✓' }))).toEqual({ key: 'done' });
    expect(progressLine(progress({ tier: 'partial', text: 'losse afl.' }))).toEqual({
      key: 'vague',
      text: 'losse afl.',
    });
    expect(progressLine(progress({}))).toEqual({ key: 'at', text: 'S2E5' });
  });

  it('counts hours left and writes deltas', () => {
    expect(hoursLeft(progress({}), 22)).toBe(6);
    expect(hoursLeft(progress({}), null)).toBe(11);
    expect(deltaText(1.24)).toBe('+1.2');
    expect(deltaText(-0.75)).toBe('−0.8');
    expect(deltaText(0.04)).toBe('=');
    expect(isCalculated(2)).toBe(true);
    expect(isCalculated(1)).toBe(false);
  });
});

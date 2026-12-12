import type { Progress } from '../data/series-models';
import {
  deltaText,
  epCode,
  episodeHeat,
  heatView,
  hoursLeft,
  isCalculated,
  personRank,
  progressLine,
  reviewGated,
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

  it('colours episode cells by score, else thumb, else grey', () => {
    expect(episodeHeat({ seen: false }).empty).toBe(true);
    expect(episodeHeat({ seen: false, comment: true }).review).toBe(true);
    expect(episodeHeat({ seen: true, s: 8.25 })).toMatchObject({
      text: '8.3',
      fill: 100,
      dark: true,
    });
    expect(episodeHeat({ seen: true, t: 1 }).colour).toBe('var(--good)');
    expect(episodeHeat({ seen: true, t: -1 }).colour).toBe('var(--bad)');
    expect(episodeHeat({ seen: true }).colour).toContain('color-mix');
  });

  it('makes series cells full, italic when calculated', () => {
    expect(seriesHeat(8.15, false)).toMatchObject({ text: '8.2', italic: true, fill: 100 });
    expect(seriesHeat(null, true).empty).toBe(true);
  });

  it('paints a season bar as one gradient with gaps', () => {
    const style = seasonBarStyle(
      [
        { n: 1, p: 100, s: 8, k: 1 },
        { n: 2, p: 50, s: null, k: 0 },
      ],
      [10, 10],
    );
    expect(style.background).toContain(`${tint(8, 0.7, 0.15)} 0% 50%`);
    expect(style.background).toContain('50% 75%');
    expect(style.background).toContain('transparent 75% 100%');
    expect(style.mask).toContain('calc(50% - .5px)');

    // equal widths when aired counts are unknown; no gaps past 12 seasons
    const many = seasonBarStyle(Array.from({ length: 15 }, (_, i) => ({ n: i + 1, p: 0, k: 0 })));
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

  it('gates reviews by who is further', () => {
    const behind = progress({ seen: 5 });
    const ahead = progress({ seen: 20 });
    expect(reviewGated(behind, ahead, false)).toBe(true);
    expect(reviewGated(ahead, behind, false)).toBe(false);
    expect(reviewGated(progress({ seen: 5, tier: 'done' }), ahead, false)).toBe(false);
    expect(reviewGated(null, ahead, false)).toBe(false);
    expect(reviewGated(progress({ seen: 0 }), ahead, true)).toBe(true);
  });

  it('ranks people: scored high to low, then started, then the rest', () => {
    const people = [
      { id: 1, s: null, started: false },
      { id: 2, s: 7, started: true },
      { id: 3, s: null, started: true },
      { id: 4, s: 9, started: true },
    ];
    expect(people.sort(personRank).map((p) => p.id)).toEqual([4, 2, 3, 1]);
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

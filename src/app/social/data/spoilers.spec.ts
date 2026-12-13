import { describe, expect, it } from 'vitest';
import { presetMatrix, presetOf, toggled } from './spoilers';

describe('spoiler presets', () => {
  it('normal hides stills, titles, plots below show level and comments everywhere', () => {
    const m = presetMatrix('normal');
    expect(m.stills).toEqual({ show: false, season: true, episode: true });
    expect(m.comments).toEqual({ show: true, season: true, episode: true });
    expect(m.ratings).toEqual({ show: false, season: false, episode: false });
  });

  it('strict also hides ratings and reactions per season and episode', () => {
    const m = presetMatrix('strict');
    expect(m.ratings).toEqual({ show: false, season: true, episode: true });
    expect(m.stills.show).toBe(true);
  });

  it('none hides nothing', () => {
    const m = presetMatrix('none');
    expect(Object.values(m).every((r) => !r.show && !r.season && !r.episode)).toBe(true);
  });

  it('recognises a preset and turns custom on any change', () => {
    expect(presetOf(presetMatrix('strict'))).toBe('strict');
    const changed = toggled(presetMatrix('normal'), 'ratings', 'episode');
    expect(changed.ratings.episode).toBe(true);
    expect(presetOf(changed)).toBe('custom');
    expect(presetOf(toggled(changed, 'ratings', 'episode'))).toBe('normal');
  });
});

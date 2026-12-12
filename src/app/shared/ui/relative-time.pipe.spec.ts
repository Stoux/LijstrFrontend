import { relativeTime } from './relative-time.pipe';

describe('relativeTime', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const day = 86_400_000;

  it('steps from minutes to years', () => {
    expect(relativeTime(ago(10_000), 'nl', now)).toBe('nu');
    expect(relativeTime(ago(12 * 60_000), 'nl', now)).toBe('12m');
    expect(relativeTime(ago(3 * 3_600_000), 'nl', now)).toBe('3u');
    expect(relativeTime(ago(5 * day), 'nl', now)).toBe('5d');
    expect(relativeTime(ago(29 * day), 'nl', now)).toBe('4w');
    expect(relativeTime(ago(250 * day), 'nl', now)).toBe('8mnd');
    expect(relativeTime(ago(800 * day), 'en', now)).toBe('2y');
  });
});

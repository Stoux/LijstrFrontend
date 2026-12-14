/**
 * Score maths shared by every screen. Mirrors the backend's `nl.lijstr.opinions.calculation`
 * (`Scores`, `Verdicts`): same rounding, same colour stops, so a number never differs between a
 * server-computed and a client-computed spot.
 */

export interface Average {
  value: number;
  n: number;
}

/**
 * One decimal, half up, on the shortest decimal form of the number: the backend rounds
 * `BigDecimal.valueOf(double)` (Java 19+ prints the same shortest form as JavaScript), so 0.15
 * becomes 0.2 there and here, where `Math.round(0.15 * 10)` would give 0.1.
 */
export function round1(value: number): number {
  if (!Number.isFinite(value)) {
    return value;
  }
  const text = Math.abs(value).toString();
  if (text.includes('e')) {
    // only tiny float noise (< 1e-6) or absurdly large values get here
    return Math.abs(value) < 1 ? 0 : value;
  }
  const [whole, fraction = ''] = text.split('.');
  let tenths = Number(whole) * 10 + Number(fraction[0] ?? '0');
  if ((fraction[1] ?? '0') >= '5') {
    tenths += 1;
  }
  const rounded = tenths / 10;
  return value < 0 && rounded !== 0 ? -rounded : rounded;
}

/** Mean of the scores, null without any. */
export function average(scores: readonly number[]): Average | null {
  if (!scores.length) {
    return null;
  }
  let sum = 0;
  for (const score of scores) {
    sum += score;
  }
  return { value: round1(sum / scores.length), n: scores.length };
}

/** `theirs − mine`, null when either is missing. */
export function delta(
  theirs: number | null | undefined,
  mine: number | null | undefined,
): number | null {
  return theirs == null || mine == null ? null : round1(theirs - mine);
}

const HUE_STOPS: readonly [number, number][] = [
  [0, 18],
  [4, 22],
  [6, 62],
  [7.3, 110],
  [8.5, 150],
  [10, 178],
];

/** Hue on the OKLCH scale, interpolated between the stops of calculations.md §1. */
export function hue(score: number): number {
  const v = Math.min(10, Math.max(0, score));
  for (let i = 1; i < HUE_STOPS.length; i++) {
    const [toScore, toHue] = HUE_STOPS[i];
    if (v <= toScore) {
      const [fromScore, fromHue] = HUE_STOPS[i - 1];
      return fromHue + ((v - fromScore) / (toScore - fromScore)) * (toHue - fromHue);
    }
  }
  return HUE_STOPS[HUE_STOPS.length - 1][1];
}

/** CSS colour for a score (lightness 0.68, chroma 0.16, as the backend documents). */
export function scoreColor(score: number | null | undefined): string | null {
  return score == null ? null : `oklch(0.68 0.16 ${Math.round(hue(score) * 10) / 10})`;
}

/** "7.4"; scores always show one decimal. */
export function formatScore(score: number | null | undefined): string {
  return score == null ? '–' : round1(score).toFixed(1);
}

export type VerdictKind = 'none' | 'split' | 'loved' | 'solid' | 'avoid';

export interface Verdict<K> {
  kind: VerdictKind;
  average: Average | null;
  /** Score ≥ 8, highest first. */
  fans: K[];
  /** Score below 6, lowest first. */
  dislikers: K[];
  /** Your score minus the reviewers' mean, when you scored it. */
  youVsThem: number | null;
}

/** Tuned on the real scores (median 6.9): ~5 % Verdeeld, ~22 % Afrader. Same as the backend. */
export const SPLIT_SPREAD = 3;
const LOVED = 8;
const SOLID = 6;

/** The verdict line over your reviewers' latest scores (calculations.md §9). */
export function verdictOf<K>(scores: ReadonlyMap<K, number>, mine?: number | null): Verdict<K> {
  const values = [...scores.values()];
  const avg = average(values);
  if (!avg) {
    return { kind: 'none', average: null, fans: [], dislikers: [], youVsThem: null };
  }
  const spread = Math.max(...values) - Math.min(...values);
  const kind: VerdictKind =
    spread >= SPLIT_SPREAD
      ? 'split'
      : avg.value >= LOVED
        ? 'loved'
        : avg.value >= SOLID
          ? 'solid'
          : 'avoid';
  const entries = [...scores.entries()];
  const raw = values.reduce((a, b) => a + b, 0) / values.length;
  return {
    kind,
    average: avg,
    fans: entries
      .filter(([, s]) => s >= 8)
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k),
    dislikers: entries
      .filter(([, s]) => s < 6)
      .sort((a, b) => a[1] - b[1])
      .map(([k]) => k),
    youVsThem: mine == null ? null : round1(mine - raw),
  };
}

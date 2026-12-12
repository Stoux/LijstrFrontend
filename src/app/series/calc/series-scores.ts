/**
 * Season and series scores, thumbs and "verdeeld" (calculations.md §5). Mirrors the backend's
 * `nl.lijstr.opinions.calculation.SeasonScores` so an optimistic number on the season page is the
 * one the server answers with.
 */
import { round1 } from '../../shared/calc/scores';
import type { ScoreKind } from '../data/series-models';

export const MIN_COVERAGE = 0.25;
export const TENTATIVE_BELOW = 0.4;
export const MIN_THUMBS = 3;
export const FOR_FROM = 7;
export const AGAINST_BELOW = 6;

export const KIND_NONE = 0;
export const KIND_EXPLICIT = 1;
export const KIND_CALCULATED = 2;
export const KIND_TENTATIVE = 3;
export const KIND_THUMBS = 4;

/** The reactions that count in tallies; any other emoji is allowed but folds into "+n". */
export const FIXED_REACTIONS = ['🔥', '😂', '😭', '🤯', '😱', '😴'] as const;

export interface SeasonScore {
  value: number | null;
  kind: ScoreKind;
  /** Episodes with a number, for "7.8 · 6/10 met cijfer". */
  numbered: number;
  aired: number;
}

export interface EpisodeVote {
  score?: number | null;
  thumb?: 1 | -1 | null;
}

/** Position on the score colour scale from thumbs: `3 + 6 × up share`. */
export function thumbColour(up: number, down: number): number {
  return round1(3 + (6 * up) / (up + down));
}

export function seasonScore(
  explicit: number | null | undefined,
  episodeScores: readonly number[],
  aired: number,
  up = 0,
  down = 0,
): SeasonScore {
  const numbered = episodeScores.length;
  const needed = Math.max(1, Math.ceil(MIN_COVERAGE * aired));
  if (explicit != null) {
    return { value: explicit, kind: KIND_EXPLICIT, numbered, aired };
  }
  if (numbered > 0 && numbered >= needed) {
    const mean = episodeScores.reduce((a, b) => a + b, 0) / numbered;
    const kind = numbered < TENTATIVE_BELOW * aired ? KIND_TENTATIVE : KIND_CALCULATED;
    return { value: round1(mean), kind, numbered, aired };
  }
  if (up + down >= MIN_THUMBS) {
    return { value: thumbColour(up, down), kind: KIND_THUMBS, numbered, aired };
  }
  return { value: null, kind: KIND_NONE, numbered, aired };
}

/** Explicit wins; else the mean of the seasons with a real score (thumbs don't count). */
export function seriesScore(
  explicit: number | null | undefined,
  seasons: readonly { value: number | null; kind: ScoreKind }[],
): SeasonScore {
  if (explicit != null) {
    return { value: explicit, kind: KIND_EXPLICIT, numbered: 0, aired: 0 };
  }
  const scored = seasons
    .filter((s) => s.kind !== KIND_NONE && s.kind !== KIND_THUMBS && s.value != null)
    .map((s) => s.value as number);
  if (!scored.length) {
    return { value: null, kind: KIND_NONE, numbered: 0, aired: 0 };
  }
  return {
    value: round1(scored.reduce((a, b) => a + b, 0) / scored.length),
    kind: KIND_CALCULATED,
    numbered: 0,
    aired: 0,
  };
}

// A number decides; else the thumb. 6.0-6.9 counts for neither side.
function side(vote: EpisodeVote): boolean | null {
  const score = vote.score;
  if (score != null) {
    return score >= FOR_FROM ? true : score < AGAINST_BELOW ? false : null;
  }
  return vote.thumb === 1 ? true : vote.thumb === -1 ? false : null;
}

/** Split when the smaller side is at least a third: for = ≥ 7 or 👍, against = < 6 or 👎. */
export function isSplit(votes: readonly EpisodeVote[]): boolean {
  const sides = votes.map(side).filter((s): s is boolean => s !== null);
  const pro = sides.filter(Boolean).length;
  const smaller = Math.min(pro, sides.length - pro);
  return smaller > 0 && 3 * smaller >= sides.length;
}

/** Score kinds shown as a number; thumbs only ever colour. */
export function showsNumber(kind: ScoreKind): boolean {
  return kind === KIND_EXPLICIT || kind === KIND_CALCULATED || kind === KIND_TENTATIVE;
}

import { formatScore, scoreColor } from '../../shared/calc/scores';
import { userColor } from '../../shared/ui/avatar';
import { A_NO, A_UNSURE, A_YES, F_REVIEW, F_WANT, type FilmRec } from '../data/film-records';

export type CellKind = 'score' | 'seen' | 'no' | 'unsure' | 'want' | 'none';

export interface CellView {
  kind: CellKind;
  text: string;
  color: string | null;
  review: boolean;
}

// lookup tables, so a row render only indexes (score x10 → text and colour)
const SCORES: CellView[][] = [false, true].map((review) =>
  Array.from({ length: 101 }, (_, s) => ({
    kind: 'score' as const,
    text: formatScore(s / 10),
    color: scoreColor(s / 10),
    review,
  })),
);
const STATE = (kind: CellKind, text: string): CellView => ({
  kind,
  text,
  color: null,
  review: false,
});
const SEEN = STATE('seen', '✓');
const NO = STATE('no', '×');
const UNSURE = STATE('unsure', '?');
const WANT = STATE('want', '');
const NONE = STATE('none', '–');

/** One member's cell: score, else seen / not seen / unsure / wil zien / nothing (OPEN-QUESTIONS §33). */
export function cellOf(rec: FilmRec, slot: number): CellView {
  if (slot < 0) {
    return NONE;
  }
  const s = rec.s[slot];
  if (s) {
    return SCORES[rec.f[slot] & F_REVIEW ? 1 : 0][s];
  }
  switch (rec.a[slot]) {
    case A_YES:
      return SEEN;
    case A_NO:
      return NO;
    case A_UNSURE:
      return UNSURE;
    default:
      return rec.f[slot] & F_WANT ? WANT : NONE;
  }
}

/** A score from the server (group mean, IMDb) as a cell. */
export function scoreCell(score: number | null | undefined): CellView {
  return score == null ? NONE : (SCORES[0][Math.round(score * 10)] ?? NONE);
}

/** The same colour as the person's avatar: their own pick, else from the id. */
export function memberColor(id: number, picked?: string | null): string {
  return userColor(id, picked);
}

export { TMDB } from '../../shared/ui/tmdb';

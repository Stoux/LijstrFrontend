import { formatScore, scoreColor } from '../../shared/calc/scores';
import type { Bar } from '../data/series-models';
import { A_NO, A_UNSURE, A_YES, F_REVIEW, F_WANT, type ShowRec } from '../data/show-records';

export type ShowCellKind = 'score' | 'none' | 'seen' | 'no' | 'unsure' | 'want';

export interface ShowCellView {
  kind: ShowCellKind;
  /** The series score, or a state mark (✓ × ? –). */
  text: string;
  color: string | null;
  review: boolean;
  bars: readonly Bar[] | null;
  /** Where they are: "S2E5", "✓", "52%"; empty when not started. */
  progress: string;
  stopped: boolean;
}

const MARKS: Record<Exclude<ShowCellKind, 'score'>, string> = {
  none: '–',
  seen: '✓',
  no: '×',
  unsure: '?',
  want: '',
};

/** One member's cell: series score + season bar + where they are, else their answer. */
export function showCellOf(rec: ShowRec, slot: number): ShowCellView {
  const p = slot >= 0 ? rec.p[slot] : null;
  const s = slot >= 0 ? rec.s[slot] : 0;
  const review = slot >= 0 && (rec.f[slot] & F_REVIEW) !== 0;
  let kind: ShowCellKind = 'none';
  if (s) {
    kind = 'score';
  } else if (!p && slot >= 0) {
    const a = rec.a[slot];
    kind =
      a === A_YES
        ? 'seen'
        : a === A_NO
          ? 'no'
          : a === A_UNSURE
            ? 'unsure'
            : rec.f[slot] & F_WANT
              ? 'want'
              : 'none';
  }
  return {
    kind,
    text: kind === 'score' ? formatScore(s / 10) : MARKS[kind],
    color: kind === 'score' ? scoreColor(s / 10) : null,
    review,
    bars: slot >= 0 ? rec.bars[slot] : null,
    progress: p?.text ?? '',
    stopped: p?.status === 'stopped',
  };
}

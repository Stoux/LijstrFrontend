import { BOOKMARK, NOT_SEEN, REVIEW, REWATCH, SEEN, UNSURE } from './fixture';
import type { TitleRec } from './spike-data';

export type CellKind = 'score' | 'seen' | 'no' | 'unsure' | 'bookmark' | 'none';

export interface CellView {
  kind: CellKind;
  text: string;
  color: string | null;
  review: boolean;
  rewatch: boolean;
}

function scoreColor(score: number): string {
  const t = Math.min(1, Math.max(0, (score / 10 - 3) / 6));
  return `oklch(0.75 0.16 ${Math.round(25 + t * 120)})`;
}

// lookup tables, so a row render only indexes; never formats
const SCORES: CellView[] = Array.from({ length: 101 * 4 }, (_, i) => {
  const score = i >> 2;
  return {
    kind: 'score',
    text: (score / 10).toFixed(1),
    color: scoreColor(score),
    review: (i & 1) !== 0,
    rewatch: (i & 2) !== 0,
  };
});

const STATES: Record<Exclude<CellKind, 'score'>, CellView> = {
  seen: { kind: 'seen', text: '✓', color: null, review: false, rewatch: false },
  no: { kind: 'no', text: '×', color: null, review: false, rewatch: false },
  unsure: { kind: 'unsure', text: '?', color: null, review: false, rewatch: false },
  bookmark: { kind: 'bookmark', text: '', color: null, review: false, rewatch: false },
  none: { kind: 'none', text: '–', color: null, review: false, rewatch: false },
};

export function cellOf(score: number, flags: number): CellView {
  if (score) {
    return SCORES[(score << 2) | (flags & REVIEW ? 1 : 0) | (flags & REWATCH ? 2 : 0)];
  }
  const state = flags & 3;
  if (state === NOT_SEEN) {
    return STATES.no;
  }
  if (state === UNSURE) {
    return STATES.unsure;
  }
  if (flags & BOOKMARK) {
    return STATES.bookmark;
  }
  return state === SEEN ? STATES.seen : STATES.none;
}

/** Average score x10 over `slots`, or -1 when nobody scored it. */
export function averageOf(record: TitleRec, slots: readonly number[]): number {
  let sum = 0;
  let n = 0;
  for (const slot of slots) {
    if (record.scores[slot]) {
      sum += record.scores[slot];
      n++;
    }
  }
  return n ? Math.round(sum / n) : -1;
}

export function averageCell(average: number): CellView {
  return average < 0 ? STATES.none : SCORES[average << 2];
}

/** Same hue formula as the shared avatar. */
export function memberColor(id: number): string {
  return `oklch(0.6 0.15 ${(id * 47) % 360})`;
}

/** No posters in the fixture: a gradient tile per title. */
export function posterOf(id: number): string {
  const hue = (id * 137) % 360;
  return `linear-gradient(160deg, oklch(0.5 0.12 ${hue}), oklch(0.24 0.06 ${(hue + 50) % 360}))`;
}

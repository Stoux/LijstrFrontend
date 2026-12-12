/** How series numbers look: heatmap cells, season bars, progress lines (calculations.md §5-6). */
import { formatScore, hue, round1 } from '../../shared/calc/scores';
import type { Bar, Ep, HeatCell, Progress, ProgressFields, ScoreKind } from '../data/series-models';
import { KIND_CALCULATED, KIND_TENTATIVE, showsNumber } from './series-scores';

export function epCode(ep: Pick<Ep, 's' | 'e'> | null | undefined): string {
  return ep ? `S${ep.s}E${ep.e}` : '';
}

/** Score colour at a given lightness / chroma (bars are a touch lighter and softer). */
export function tint(score: number, lightness = 0.68, chroma = 0.16): string {
  return `oklch(${lightness} ${chroma} ${Math.round(hue(score) * 10) / 10})`;
}

const GREY_SEEN = 'color-mix(in oklab, var(--foreground) 24%, var(--surface-2))';
const GREY_BAR = 'color-mix(in oklab, var(--muted-foreground) 70%, transparent)';

export interface HeatView {
  /** 0-100, the part filled left to right for the episodes seen. */
  fill: number;
  colour: string;
  /** "7.4", "~6.1" or "" (thumbs never show a number). */
  text: string;
  italic: boolean;
  dim: boolean;
  /** Dark ink on a filled, coloured cell. */
  dark: boolean;
  review: boolean;
  empty: boolean;
}

/** A heatmap cell: fill = seen, colour = score (else thumbs, else grey), dot = review. */
export function heatView(
  cell: Pick<HeatCell, 'score' | 'k' | 'seenPct' | 'review'> | null,
): HeatView {
  if (!cell || (!cell.seenPct && cell.score == null)) {
    return {
      fill: 0,
      colour: '',
      text: '',
      italic: false,
      dim: false,
      dark: false,
      review: !!cell?.review,
      empty: true,
    };
  }
  const coloured = cell.score != null && cell.k !== 0;
  const numbered = coloured && showsNumber(cell.k);
  const tentative = cell.k === KIND_TENTATIVE;
  return {
    fill: cell.score != null && cell.seenPct === 0 ? 100 : cell.seenPct,
    colour: coloured ? tint(cell.score as number) : GREY_SEEN,
    text: numbered ? (tentative ? '~' : '') + formatScore(cell.score) : '',
    italic: cell.k === KIND_CALCULATED || tentative,
    dim: tentative,
    dark: coloured && cell.seenPct >= 50,
    review: cell.review,
    empty: false,
  };
}

/** An episode cell: seen = filled, colour = score, else 👍 good / 👎 bad, else grey. */
export function episodeHeat(row: {
  seen: boolean;
  s?: number | null;
  /** 1 thumbs up, -1 down */
  t?: number | null;
  comment?: boolean;
}): HeatView {
  const scored = row.s != null;
  if (!row.seen && !scored && !row.t) {
    return { ...heatView(null), review: !!row.comment };
  }
  const colour = scored
    ? tint(row.s as number)
    : row.t === 1
      ? 'var(--good)'
      : row.t === -1
        ? 'var(--bad)'
        : GREY_SEEN;
  return {
    fill: 100,
    colour,
    text: scored ? formatScore(row.s) : '',
    italic: false,
    dim: false,
    dark: scored || !!row.t,
    review: !!row.comment,
    empty: false,
  };
}

/** A whole-series cell (explicit or calculated series score), always full. */
export function seriesHeat(score: number | null | undefined, explicit: boolean): HeatView {
  return heatView(
    score == null ? null : { score, k: explicit ? 1 : 2, seenPct: 100, review: false },
  );
}

export interface BarStyle {
  background: string;
  mask: string | null;
}

/**
 * A season bar as ONE element (big virtual lists): a hard-stop gradient per season, width by
 * aired episodes (equal when unknown), the seen part tinted by the season score. Gaps between
 * seasons are a mask, left out past 12 seasons where they get busy.
 */
export function seasonBarStyle(bars: readonly Bar[], widths?: readonly number[]): BarStyle {
  const weights = bars.map((_, i) => Math.max(0, widths?.[i] ?? 1));
  const total = weights.reduce((a, b) => a + b, 0);
  if (!bars.length || !total) {
    return { background: 'var(--surface-2)', mask: null };
  }
  const f = (x: number) => +x.toFixed(3);
  const stops: { colour: string; a: number; b: number }[] = [];
  const paint = (colour: string, a: number, b: number) => {
    const last = stops.at(-1);
    if (last && last.colour === colour && Math.abs(last.b - a) < 1e-6) {
      last.b = b;
    } else {
      stops.push({ colour, a, b });
    }
  };
  const bounds: number[] = [];
  let pos = 0;
  bars.forEach(({ p: seenPct, s: score, k }, i) => {
    const a = (pos / total) * 100;
    pos += weights[i];
    const b = (pos / total) * 100;
    if (i < bars.length - 1 && weights[i] > 0) {
      bounds.push(b);
    }
    const colour = score != null && k !== 0 ? tint(score, 0.7, 0.15) : GREY_BAR;
    const x = a + ((b - a) * Math.min(100, Math.max(0, seenPct))) / 100;
    paint(colour, a, x);
    paint('transparent', x, b);
  });
  const background = `linear-gradient(90deg,${stops
    .filter((s) => s.b > s.a)
    .map((s) => `${s.colour} ${f(s.a)}% ${f(s.b)}%`)
    .join(',')}),var(--surface-2)`;
  if (bars.length > 12 || !bounds.length) {
    return { background, mask: null };
  }
  const parts = [`#000 0 calc(${f(bounds[0])}% - .5px)`];
  bounds.forEach((b, i) => {
    const next = i < bounds.length - 1 ? `calc(${f(bounds[i + 1])}% - .5px)` : '100%';
    parts.push(`transparent calc(${f(b)}% - .5px) calc(${f(b)}% + .5px)`);
    parts.push(`#000 calc(${f(b)}% + .5px) ${next}`);
  });
  return { background, mask: `linear-gradient(90deg,${parts.join(',')})` };
}

export type ProgressLine =
  { key: 'notStarted' } | { key: 'stoppedAt' | 'at' | 'vague'; text: string } | { key: 'done' };

/** "niet begonnen" / "bij S6E24" / "gestopt bij S4E5" / "uitgekeken" / "~ losse afl.". */
export function progressLine(p: ProgressFields | null | undefined): ProgressLine {
  if (!p || !p.text) {
    return { key: 'notStarted' };
  }
  if (p.status === 'stopped') {
    return { key: 'stoppedAt', text: p.text };
  }
  if (p.tier === 'done') {
    return { key: 'done' };
  }
  if (p.tier === 'partial') {
    return { key: 'vague', text: p.text };
  }
  return { key: 'at', text: p.text };
}

/** Hours left to the last aired episode, at the show's episode runtime (45 min fallback). */
export function hoursLeft(p: Progress, runtime: number | null | undefined): number {
  return Math.round((Math.max(0, p.aired - p.seen) * (runtime || 45)) / 60);
}

/** `+1.2` / `−0.8` / `=` (below 0.05). */
export function deltaText(d: number): string {
  const r = round1(d);
  if (Math.abs(r) < 0.05) {
    return '=';
  }
  return (r > 0 ? '+' : '−') + Math.abs(r).toFixed(1);
}

/** Season score kinds shown in italics (not your own number). */
export function isCalculated(kind: ScoreKind): boolean {
  return kind === KIND_CALCULATED || kind === KIND_TENTATIVE;
}

/**
 * A show review is hidden when its author is further than you (spoiler gating, calculations §12).
 * Not started yet: only when the author flagged it, you want reviews to decide whether to start.
 */
export function reviewGated(
  mine: ProgressFields | null | undefined,
  theirs: ProgressFields,
  spoiler: boolean,
): boolean {
  if (!mine || mine.seen === 0) {
    return spoiler;
  }
  return mine.tier !== 'done' && theirs.seen > mine.seen;
}

/** Others on a show page: with a score first (high to low), then started, then the rest. */
export function personRank(a: PersonOrder, b: PersonOrder): number {
  const rank = (p: PersonOrder) => (p.s != null ? 0 : p.started ? 1 : 2);
  return rank(a) - rank(b) || (b.s ?? 0) - (a.s ?? 0);
}

export interface PersonOrder {
  s?: number | null;
  started: boolean;
}

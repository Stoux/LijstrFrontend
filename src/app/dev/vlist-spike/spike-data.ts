import type { BucketOf } from '../../shared/vlist/jump-map';
import type { SpikeDto } from './fixture';

export type SpikeSort = 'activity' | 'title' | 'year';
export type SpikeLayout = 'hybrid' | 'grid' | 'matrix';

export interface TitleRec {
  id: number;
  title: string;
  year: number;
  imdb: number;
  mc: number;
  discussion: number;
  scores: Uint8Array;
  flags: Uint8Array;
  days: Uint16Array;
  sortTitle: string;
  letter: string;
}

const ARTICLE = /^(the|a|an|de|het|een) /;

/** Snapshot rows into records once: typed arrays per reviewer, sort keys precomputed. */
export function hydrate(dto: SpikeDto): TitleRec[] {
  return dto.titles.map(([id, title, year, imdb, mc, discussion, scores, flags, days]) => {
    const sortTitle = title.toLowerCase().replace(ARTICLE, '');
    const first = sortTitle[0]?.toUpperCase() ?? '#';
    return {
      id,
      title,
      year,
      imdb,
      mc,
      discussion,
      scores: Uint8Array.from(scores),
      flags: Uint8Array.from(flags),
      days: Uint16Array.from(days),
      sortTitle,
      letter: first >= 'A' && first <= 'Z' ? first : '#',
    };
  });
}

/** Last activity of you and the pinned reviewers: the default "recent activity" sort key. */
export function activityOf(days: ArrayLike<number>, slots: readonly number[]): number {
  let max = 0;
  for (const slot of slots) {
    if (days[slot] > max) {
      max = days[slot];
    }
  }
  return max;
}

/**
 * Activity, newest first, ties on id descending. Defined once, implemented twice: the backend's
 * head endpoint must order exactly like this, or the swap to the full list moves rows.
 */
export function compareActivity(
  a: { id: number; days: ArrayLike<number> },
  b: { id: number; days: ArrayLike<number> },
  slots: readonly number[],
): number {
  return activityOf(b.days, slots) - activityOf(a.days, slots) || b.id - a.id;
}

/** Sorted indices into `records`. Numeric keys, nulls last, a stable tie-break. */
export function sortIndices(
  records: readonly TitleRec[],
  sort: SpikeSort,
  slots: readonly number[],
): number[] {
  const indices = records.map((_, i) => i);
  if (sort === 'activity') {
    const keys = Float64Array.from(records, (r) => activityOf(r.days, slots));
    return indices.sort((a, b) => keys[b] - keys[a] || records[b].id - records[a].id);
  }
  const byTitle = (a: number, b: number) => {
    const x = records[a].sortTitle;
    const y = records[b].sortTitle;
    return x < y ? -1 : x > y ? 1 : records[a].id - records[b].id;
  };
  return sort === 'title'
    ? indices.sort(byTitle)
    : indices.sort((a, b) => records[b].year - records[a].year || byTitle(a, b));
}

// dev-only, so English; the real list takes its labels from i18n
const AGE: [days: number, key: string, short: string, label: string][] = [
  [7, 'week', 'Wk', 'This week'],
  [31, 'month', 'Mo', 'This month'],
  [365, 'year', 'Yr', 'This year'],
];

export function bucketOf(
  record: TitleRec,
  sort: SpikeSort,
  slots: readonly number[],
  today: number,
): BucketOf {
  if (sort === 'title') {
    return { key: record.letter, short: record.letter, label: record.letter };
  }
  if (sort === 'year') {
    const decade = Math.floor(record.year / 10) * 10;
    return { key: String(decade), short: `'${String(decade).slice(2)}`, label: `${decade}s` };
  }
  const last = activityOf(record.days, slots);
  const age = AGE.find(([days]) => last > 0 && today - last <= days);
  return age
    ? { key: age[1], short: age[2], label: age[3] }
    : { key: 'old', short: 'Old', label: 'Older' };
}

/** The head response: the first `limit` rows of the default sort, plus the full size. */
export function headOf(dto: SpikeDto, slots: readonly number[], limit: number): SpikeDto {
  const titles = [...dto.titles]
    .sort((a, b) => compareActivity({ id: a[0], days: a[8] }, { id: b[0], days: b[8] }, slots))
    .slice(0, limit);
  return { ...dto, titles, total: dto.titles.length };
}

// Row heights. Every one is computed from the record, so nothing needs measuring and jumps land.
export const TABLE_ROW = 64;
export const MATRIX_ROW = 28;
const CARD_BASE = 70;
const CARD_LINE = 26;
const CARD_CHIPS_PER_LINE = 4;
/** Placeholder rows before the full list is in: two chip lines, the most common card. */
export const CARD_ESTIMATE = CARD_BASE + 2 * CARD_LINE;
export const GRID_GAP = 16;
/** Poster cards show at most this many reviewer lines (plus "+N meer"), so all are equally tall. */
export const GRID_LINES = 4;

/** Mobile card: header plus one line per four chips (you plus pinned reviewers with data). */
export function cardHeight(record: TitleRec, pins: readonly number[]): number {
  let chips = 1;
  for (const slot of pins) {
    if (record.scores[slot] || record.flags[slot]) {
      chips++;
    }
  }
  return CARD_BASE + Math.ceil(chips / CARD_CHIPS_PER_LINE) * CARD_LINE;
}

/** Poster card: 2:3 poster, a title line and `GRID_LINES` reviewer lines. */
export function gridCardHeight(cardWidth: number): number {
  return Math.round(cardWidth * 1.5) + 28 + GRID_LINES * 20;
}

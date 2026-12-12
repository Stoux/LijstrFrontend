/**
 * "Hele serie in één keer" (seen-lab F · Stappen): what you say per season, and what that means
 * for your status. A season is ✓ all, ~ some (don't know which), ? unsure, a number (up to that
 * episode) or none.
 */
import type { SeasonStateKind } from '../data/series-models';

export type SeasonMark = 'all' | 'some' | 'unsure' | 'none' | number;
export type SeasonMap = Readonly<Record<number, SeasonMark>>;

export interface EntrySeason {
  n: number;
  /** Aired episodes. */
  eps: number;
  year: number | null;
}

export type How = 'all' | 'upto' | 'ep' | 'tv';

/** done: all seen + ended · caughtup: all seen + running · epask / ask: ask "kijk je nog?" · none */
export type WatchCase = 'done' | 'caughtup' | 'epask' | 'ask' | 'none';

export const fill = (seasons: readonly EntrySeason[], mark: SeasonMark): SeasonMap =>
  Object.fromEntries(seasons.map((s) => [s.n, mark]));

export function uptoSeason(seasons: readonly EntrySeason[], n: number): SeasonMap {
  return Object.fromEntries(seasons.map((s) => [s.n, s.n <= n ? 'all' : 'none']));
}

/** Up to episode `e` of season `n`; the whole season when that's its last episode. */
export function uptoEpisode(seasons: readonly EntrySeason[], n: number, e: number): SeasonMap {
  return Object.fromEntries(
    seasons.map((s) => [s.n, s.n < n ? 'all' : s.n === n ? (e >= s.eps ? 'all' : e) : 'none']),
  );
}

/**
 * "Op tv", last watched in year Y: everything aired by then is ? (could be a rerun), later
 * seasons none. No year: all ?.
 */
export function tvUntil(seasons: readonly EntrySeason[], year: number | null): SeasonMap {
  if (year === null) {
    return fill(seasons, 'unsure');
  }
  const last = [...seasons].reverse().find((s) => (s.year ?? 0) <= year) ?? seasons[0];
  return Object.fromEntries(seasons.map((s) => [s.n, s.n <= last.n ? 'unsure' : 'none']));
}

/** The years the show aired, first to last. */
export function airYears(seasons: readonly EntrySeason[]): number[] {
  const years = seasons.map((s) => s.year).filter((y): y is number => !!y);
  if (!years.length) return [];
  const out: number[] = [];
  for (let y = Math.min(...years); y <= Math.max(...years); y++) out.push(y);
  return out;
}

/** "t/m S{n}" when the map is exactly that, else null. */
export function uptoMatch(seasons: readonly EntrySeason[], map: SeasonMap): number | null {
  const v = seasons.map((s) => map[s.n]);
  const k = v.lastIndexOf('all');
  if (k < 0) return null;
  const ok =
    v.slice(0, k + 1).every((x) => x === 'all') && v.slice(k + 1).every((x) => x === 'none');
  return ok ? seasons[k].n : null;
}

export function watchCase(
  seasons: readonly EntrySeason[],
  map: SeasonMap,
  running: boolean,
): WatchCase {
  const v = seasons.map((s) => map[s.n] ?? 'none');
  const k = Math.max(v.lastIndexOf('all'), ...v.map((x, i) => (typeof x === 'number' ? i : -1)));
  if (k < 0) return 'none';
  if (typeof v[k] === 'number') return 'epask';
  if (k === v.length - 1) {
    return v.slice(0, k).every((x) => x !== 'none') && running ? 'caughtup' : 'done';
  }
  return 'ask';
}

/** The `PUT /shows/{id}/seasons` states. */
export function statesOf(
  seasons: readonly EntrySeason[],
  map: SeasonMap,
): { n: number; state: SeasonStateKind; upto?: number }[] {
  return seasons.map((s) => {
    const m = map[s.n] ?? 'none';
    return typeof m === 'number' ? { n: s.n, state: 'upto', upto: m } : { n: s.n, state: m };
  });
}

export type Summary =
  | { key: 'nothing' }
  | { key: 'all' }
  | { key: 'uptoSeason'; n: number }
  | { key: 'uptoEpisode'; n: number; e: number }
  | { key: 'mixed'; all: number; some: number; unsure: number };

/** One line for the bar: "Alles", "t/m S3", "t/m S4E7" or the counts. */
export function summaryOf(seasons: readonly EntrySeason[], map: SeasonMap): Summary {
  const v = seasons.map((s) => map[s.n] ?? 'none');
  if (v.every((x) => x === 'none')) return { key: 'nothing' };
  if (v.every((x) => x === 'all')) return { key: 'all' };
  const upto = uptoMatch(seasons, map);
  if (upto !== null) return { key: 'uptoSeason', n: upto };
  const k = v.findIndex((x) => typeof x === 'number');
  if (
    k >= 0 &&
    v.slice(0, k).every((x) => x === 'all') &&
    v.slice(k + 1).every((x) => x === 'none')
  ) {
    return { key: 'uptoEpisode', n: seasons[k].n, e: v[k] as number };
  }
  return {
    key: 'mixed',
    all: v.filter((x) => x === 'all' || typeof x === 'number').length,
    some: v.filter((x) => x === 'some').length,
    unsure: v.filter((x) => x === 'unsure').length,
  };
}

/** Episodes known as seen (✓ and t/m), for "t/m S4E7 · 52 afl.". */
export function knownEpisodes(seasons: readonly EntrySeason[], map: SeasonMap): number {
  return seasons.reduce((n, s) => {
    const m = map[s.n];
    return n + (m === 'all' ? s.eps : typeof m === 'number' ? m : 0);
  }, 0);
}

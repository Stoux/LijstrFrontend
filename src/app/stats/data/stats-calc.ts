import type { Lang } from '../../core/i18n/i18n';
import type { Bucket as StatsBucket, MemberScore } from '../../core/api/models';
import type { StatsType } from './stats-models';

/** Strictest / kindest only count members with this many scores (contract: client picks). */
export const MIN_SCORES_FOR_AVG = 20;

const LOCALE: Record<Lang, string> = { nl: 'nl-NL', en: 'en-GB' };

/** "1.234" / "1,234" */
export function formatCount(n: number, lang: Lang): string {
  return new Intl.NumberFormat(LOCALE[lang]).format(n);
}

/** Whole hours, never "0" for a bit of watching. */
export function hoursOf(minutes: number): number {
  return minutes > 0 ? Math.max(1, Math.round(minutes / 60)) : 0;
}

/** Short and long month names, January = 1. */
export function monthName(month: number, lang: Lang, style: 'short' | 'long' = 'short'): string {
  const name = new Intl.DateTimeFormat(LOCALE[lang], { month: style, timeZone: 'UTC' }).format(
    Date.UTC(2026, month - 1, 1),
  );
  return name.replace('.', '');
}

export interface BucketView {
  key: string;
  /** under the bar: "mrt" or "'24" */
  short: string;
  /** readout and table: "mrt 2026" or "2024" */
  label: string;
  films: number;
  filmHours: number;
  episodes: number;
  showHours: number;
}

export function bucketView(b: StatsBucket, lang: Lang): BucketView {
  const [year, month] = b.key.split('-');
  const short = month ? monthName(Number(month), lang) : `'${year.slice(2)}`;
  return {
    key: b.key,
    short,
    label: month ? `${short} ${year}` : year,
    films: b.films,
    filmHours: hoursOf(b.filmMinutes),
    episodes: b.episodes,
    showHours: hoursOf(b.episodeMinutes),
  };
}

/** The tallest bar of the chosen type, at least 1 so empty charts don't divide by zero. */
export function maxHours(buckets: readonly BucketView[], type: StatsType): number {
  return Math.max(
    1,
    ...buckets.map(
      (b) => (type !== 'show' ? b.filmHours : 0) + (type !== 'movie' ? b.showHours : 0),
    ),
  );
}

export interface Extremes<M> {
  strictest: M;
  kindest: M;
}

/** Lowest and highest average among members with enough scores; null under two such members. */
export function extremes<M extends Pick<MemberScore, 'avg' | 'n'>>(
  members: readonly M[],
): Extremes<M> | null {
  const ranked = members
    .filter((m) => m.avg !== null && m.avg !== undefined && m.n >= MIN_SCORES_FOR_AVG)
    .sort((a, b) => (a.avg as number) - (b.avg as number));
  return ranked.length >= 2 ? { strictest: ranked[0], kindest: ranked[ranked.length - 1] } : null;
}

/** Position on a 5-9 axis (the averages strip), clamped to the track. */
export function stripPct(avg: number): number {
  return Math.min(100, Math.max(0, ((avg - 5) / 4) * 100));
}

/** A diff bar's width: |diff| over `range` points fills the half, capped. */
export function diffPct(diff: number, range: number): number {
  return Math.min(100, (Math.abs(diff) / range) * 100);
}

import type { ProfileShow, ProfileTitle } from '../../core/api/models';
import { round1 } from '../../shared/calc/scores';
import { progressLine } from '../../series/calc/series-display';
import { opProgress } from '../../series/data/series-models';

export type ProfileType = 'all' | 'movie' | 'show';

/** A film or a series on a profile: one poster grid, one review list (prototype profile.html). */
export interface ProfileItem {
  key: string;
  kind: 'movie' | 'show';
  id: number;
  title: string;
  year: number | null;
  poster: string | null;
  s: number | null;
  /** Series: the score is their own, not calculated from seasons. */
  explicit: boolean;
  /** Last activity day. */
  d: string;
  seen: boolean;
  review: boolean;
  /** The review itself, when the view sends it; spoilers stay behind a tap. */
  reviewText: string | null;
  spoiler: boolean;
  /** Series: "S2E5", "✓", "~ losse afl.". */
  progress: string | null;
  watching: boolean;
  pct: number;
}

export function filmItems(titles: readonly ProfileTitle[]): ProfileItem[] {
  return titles.map((x) => ({
    key: `m${x.id}`,
    kind: 'movie',
    id: x.id,
    title: x.title,
    year: x.year ?? null,
    poster: x.poster ?? null,
    s: x.s ?? null,
    explicit: true,
    d: x.d ?? '',
    seen: x.a === 'yes',
    review: !!x.r,
    reviewText: x.review ?? null,
    spoiler: !!x.spoiler,
    progress: null,
    watching: false,
    pct: 0,
  }));
}

export function showItems(shows: readonly ProfileShow[]): ProfileItem[] {
  return shows.map((x) => {
    const line = progressLine(opProgress(x.op));
    return {
      key: `s${x.id}`,
      kind: 'show',
      id: x.id,
      title: x.title,
      year: x.year ?? null,
      poster: x.poster ?? null,
      s: x.op.s ?? null,
      explicit: !!x.op.sx,
      d: x.op.d ?? '',
      seen: x.op.seen > 0,
      review: !!x.op.r || !!x.review,
      reviewText: x.review ?? null,
      spoiler: !!x.spoiler,
      progress: line.key === 'done' ? '✓' : 'text' in line ? line.text : null,
      watching: x.op.st === 'watching',
      pct: x.op.pct,
    };
  });
}

/** Mean of the scores among the items, one decimal; null without any. */
export function meanScore(items: readonly ProfileItem[]): number | null {
  const scores = items.map((x) => x.s).filter((s): s is number => s !== null);
  return scores.length ? round1(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
}

/** Newest activity first, ties by id so the order is stable. */
export function byRecent(a: ProfileItem, b: ProfileItem): number {
  return b.d.localeCompare(a.d) || a.id - b.id;
}

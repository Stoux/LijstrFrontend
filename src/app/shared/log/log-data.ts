import type {
  MyRating,
  RatingVersion,
  ShowDetail,
  TitleDetail,
  TitleMeta,
  UserRef,
} from '../../core/api/models';

/** What the log flow shows, the same for films, a series and one season. */
export interface LogData {
  title: TitleMeta;
  me: { rating?: MyRating | null; earlier: RatingVersion[] } | null;
  people: { user: UserRef; s?: number | null }[];
  /** Earlier viewings (films). */
  watches: number;
  /** Series: the score from your seasons / episodes, shown until you give your own. */
  calculated: number | null;
}

/** Calculated (2) and tentative (3) season scores are not your own number. */
const OWN = 1;

export function filmLogData(d: TitleDetail): LogData {
  return {
    title: d.title,
    me: d.me ?? null,
    people: d.people,
    watches: d.me?.watches.length ?? 0,
    calculated: null,
  };
}

/** A series (`season` null) or one of its seasons, from the show page detail. */
export function showLogData(d: ShowDetail, season: number | null, meId: number | null): LogData {
  if (season === null) {
    const mine = d.people.find((p) => p.user.id === meId);
    return {
      title: d.title,
      me: d.me ? { rating: d.me.rating, earlier: d.me.earlier } : null,
      people: d.people.filter((p) => p.user.id !== meId),
      watches: 0,
      calculated: mine && !mine.sx ? (mine.s ?? null) : null,
    };
  }
  const users = new Map(d.people.map((p) => [p.user.id, p.user]));
  const cellOf = (u: number) =>
    d.heat.find((h) => h.u === u)?.cells.find((c) => c.n === season) ?? null;
  const people = d.heat.flatMap((h) => {
    const user = h.u == null || h.u === meId ? undefined : users.get(h.u);
    const cell = cellOf(h.u ?? -1);
    return user && cell?.k === OWN ? [{ user, s: cell.score ?? null }] : [];
  });
  const rating = d.me?.seasonRatings.find((r) => r.n === season);
  const mine = meId === null ? null : cellOf(meId);
  return {
    title: d.title,
    me: d.me ? { rating: rating?.rating ?? null, earlier: rating?.earlier ?? [] } : null,
    people,
    watches: 0,
    calculated: mine && mine.k !== OWN ? (mine.score ?? null) : null,
  };
}

/** `?s=3` → 3; absent or junk → undefined. */
export function optionalNumber(value: unknown): number | undefined {
  const n = Number(value);
  return value === undefined || value === null || value === '' || !Number.isFinite(n)
    ? undefined
    : n;
}

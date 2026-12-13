import { memberColor } from '../../films/list/cells';
import { round1 } from '../../shared/calc/scores';
import { personRank, reviewGated } from '../calc/series-display';
import type { PersonSeason } from '../../core/api/models';
import type { Reaction } from '../../social/data/social-models';
import type { Bar, HeatCell, MyShow, Progress, ShowDetail, UserRef } from '../data/series-models';

export interface PersonView {
  user: UserRef;
  color: string;
  isMe: boolean;
  p: Progress;
  started: boolean;
  s: number | null;
  sx: boolean;
  review: string | null;
  spoiler: boolean;
  replies: number;
  cells: readonly HeatCell[] | null;
  bars: Bar[];
  /** Their series score minus yours. */
  delta: number | null;
  gated: boolean;
  /** Their season scores / reviews; gated until you finished that season. */
  seasons: { season: PersonSeason; gated: boolean }[];
  /** For reactions on their series score / review. */
  ratingId: number | null;
  reactions: Reaction[];
  visibility: string | null;
}

export const barsOf = (cells: readonly HeatCell[] | null | undefined): Bar[] =>
  (cells ?? []).map((c) => ({ n: c.n, p: c.seenPct, s: c.score ?? null, k: c.k }));

/** Everyone on the show page: you first, then scored (high to low), started, the rest. */
export function peopleOf(
  detail: ShowDetail,
  meId: number | null,
  mine: MyShow | null,
  /** Your spoiler setting: hide reviews of seasons you haven't finished. */
  hideSeasonReviews = true,
): PersonView[] {
  const heat = new Map(detail.heat.filter((h) => h.u != null).map((h) => [h.u, h.cells]));
  const myScore = detail.totals.mine ?? null;
  const myProgress = mine?.progress ?? null;
  const myDone = new Set(
    (heat.get(meId ?? -1) ?? []).filter((c) => c.seenPct >= 100).map((c) => c.n),
  );
  const views = detail.people.map((person): PersonView => {
    const isMe = person.user.id === meId;
    const p = isMe && myProgress ? myProgress : person.progress;
    const cells = heat.get(person.user.id) ?? null;
    return {
      user: person.user,
      color: memberColor(person.user.id, person.user.color),
      isMe,
      p,
      started: p.seen > 0 || !!p.text,
      s: person.s ?? null,
      sx: person.sx,
      review: person.review ?? null,
      spoiler: person.spoiler,
      replies: person.replies,
      cells,
      bars: barsOf(cells),
      delta: !isMe && person.s != null && myScore != null ? round1(person.s - myScore) : null,
      gated: !isMe && !!person.review && reviewGated(myProgress, p, person.spoiler),
      seasons: (person.seasons ?? [])
        .filter((s) => s.review || s.s != null)
        .map((season) => ({
          season,
          gated: !isMe && hideSeasonReviews && !myDone.has(season.n),
        })),
      ratingId: person.ratingId ?? null,
      reactions: person.reactions,
      visibility: person.visibility ?? null,
    };
  });
  const me = views.filter((v) => v.isMe);
  const others = views.filter((v) => !v.isMe).sort(personRank);
  return [...me, ...others];
}

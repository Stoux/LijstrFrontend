import type { FilmRow, FilmSnapshot } from '../../core/api/models';
import {
  type MemberOps,
  type Slots,
  dayOf,
  emptyOps,
  slotsOf,
  writeOps,
} from '../../shared/data/member-ops';

export {
  A_NO,
  A_NONE,
  A_UNSURE,
  A_YES,
  F_NO_SCORE_OK,
  F_REVIEW,
  F_WANT,
  dayOf,
  opAt,
  opOf,
  today,
  withOp,
} from '../../shared/data/member-ops';

export interface FilmRec extends MemberOps {
  readonly title: string;
  readonly subtitle: string | null;
  readonly year: number | null;
  readonly poster: string | null;
  readonly runtime: number | null;
  readonly imdb: number | null;
  readonly imdbVotes: number | null;
  readonly mc: number | null;
  readonly genres: readonly number[];
  readonly providers: readonly number[];
  readonly people: readonly number[];
  readonly addedAt: number;
  /** Day of the newest add, answer, score, review or comment by anyone (the server's sort). */
  readonly activity: number;
  readonly addedBy: number | null;
  readonly groupAvg: number | null;
  readonly groupN: number;
  readonly comments: number;
  readonly sortTitle: string;
  readonly letter: string;
}

const ARTICLE = /^(the|a|an|de|het|een|l'|le|la|les|der|die|das) /;

function recordOf(row: FilmRow, slots: number, slotOf: ReadonlyMap<number, number>): FilmRec {
  const sortTitle = row.title.toLowerCase().replace(ARTICLE, '');
  const first = sortTitle.normalize('NFD')[0]?.toUpperCase() ?? '#';
  const rec: FilmRec = {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle ?? null,
    year: row.year ?? null,
    poster: row.poster ?? null,
    runtime: row.runtime ?? null,
    imdb: row.imdb ?? null,
    imdbVotes: row.imdbVotes ?? null,
    mc: row.mc ?? null,
    genres: row.genres,
    providers: row.providers,
    people: row.people,
    addedAt: dayOf(row.addedAt),
    activity: dayOf(row.activity),
    addedBy: row.addedBy ?? null,
    groupAvg: row.groupAvg ?? null,
    groupN: row.groupN,
    comments: row.comments,
    ...emptyOps(slots),
    sortTitle,
    letter: first >= 'A' && first <= 'Z' ? first : '#',
  };
  writeOps(rec, row.ops, slotOf);
  return rec;
}

export interface Hydrated extends Slots {
  records: FilmRec[];
}

/**
 * Snapshot rows into records once. Your own ops are in the snapshot too; the store lays the
 * overlay's fresher `mine` over them.
 */
export function hydrateFilms(snapshot: FilmSnapshot, viewerId: number | null): Hydrated {
  const slots = slotsOf(snapshot.members, viewerId);
  const records = snapshot.rows.map((row) => recordOf(row, slots.members.length, slots.slotOf));
  return { ...slots, records };
}

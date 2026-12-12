import {
  A_NONE,
  F_WANT,
  type MemberOps,
  type Slots,
  dayOf,
  emptyOps,
  slotsOf,
  writeOp as writeMemberOp,
} from '../../shared/data/member-ops';
import {
  type Bar,
  type ProgressFields,
  type SeriesOp,
  type SeriesRow,
  type SeriesSnapshot,
  opProgress,
} from './series-models';
import type { NextAir } from '../../core/api/models';

export { A_NO, A_NONE, A_UNSURE, A_YES, F_REVIEW, F_WANT } from '../../shared/data/member-ops';

/** The series score is explicit (next to the shared want / review flags). */
export const F_EXPLICIT = 8;

/** Per member slot on top of the shared ops: progress and season bars. */
export interface ShowRec extends MemberOps {
  readonly title: string;
  readonly subtitle: string | null;
  readonly year: number | null;
  readonly poster: string | null;
  readonly imdb: number | null;
  readonly status: string | null;
  readonly networks: readonly number[];
  readonly genres: readonly number[];
  readonly seasons: number;
  readonly nextAir: NextAir | null;
  readonly addedAt: number;
  readonly groupAvg: number | null;
  readonly groupN: number;
  readonly comments: number;
  readonly p: (ProgressFields | null)[];
  readonly bars: (readonly Bar[] | null)[];
  readonly sortTitle: string;
  readonly letter: string;
}

const ARTICLE = /^(the|a|an|de|het|een|l'|le|la|les|der|die|das) /;

function writeShowOp(rec: ShowRec, slot: number, op: SeriesOp): void {
  writeMemberOp(rec, slot, { u: op.u, a: op.a, s: op.s, w: op.w, r: op.r, d: op.d });
  if (op.sx) {
    rec.f[slot] |= F_EXPLICIT;
  }
  const p = opProgress(op);
  rec.p[slot] = p.text || p.seen ? p : null;
  rec.bars[slot] = op.bars.length ? op.bars : null;
}

function recordOf(row: SeriesRow, slots: number, slotOf: ReadonlyMap<number, number>): ShowRec {
  const sortTitle = row.title.toLowerCase().replace(ARTICLE, '');
  const first = sortTitle.normalize('NFD')[0]?.toUpperCase() ?? '#';
  const rec: ShowRec = {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle ?? null,
    year: row.year ?? null,
    poster: row.poster ?? null,
    imdb: row.imdb ?? null,
    status: row.status ?? null,
    networks: row.networks,
    genres: row.genres,
    seasons: row.seasons,
    nextAir: row.nextAir ?? null,
    addedAt: dayOf(row.addedAt),
    groupAvg: row.groupAvg ?? null,
    groupN: row.groupN,
    comments: row.comments,
    ...emptyOps(slots),
    p: new Array<ProgressFields | null>(slots).fill(null),
    bars: new Array<readonly Bar[] | null>(slots).fill(null),
    sortTitle,
    letter: first >= 'A' && first <= 'Z' ? first : '#',
  };
  for (const op of row.ops) {
    const slot = slotOf.get(op.u);
    if (slot !== undefined) {
      writeShowOp(rec, slot, op);
    }
  }
  return rec;
}

/** Snapshot rows into records once; your own ops come from the snapshot too (as Films). */
export function hydrateShows(
  snapshot: SeriesSnapshot,
  viewerId: number | null,
): Slots & { records: ShowRec[] } {
  const slots = slotsOf(snapshot.members, viewerId);
  const records = snapshot.rows.map((row) => recordOf(row, slots.members.length, slots.slotOf));
  return { ...slots, records };
}

/** A copy of the record with one member's series op replaced, so its row re-renders. */
export function withShowOp(rec: ShowRec, slot: number, op: SeriesOp): ShowRec {
  const copy: ShowRec = {
    ...rec,
    a: rec.a.slice(),
    s: rec.s.slice(),
    f: rec.f.slice(),
    d: rec.d.slice(),
    p: rec.p.slice(),
    bars: rec.bars.slice(),
  };
  writeShowOp(copy, slot, op);
  return copy;
}

/** Anything for a member in a row: answer, score, progress or wil zien. */
export function hasShowData(r: ShowRec, slot: number): boolean {
  return r.a[slot] !== A_NONE || r.s[slot] > 0 || r.p[slot] !== null || (r.f[slot] & F_WANT) !== 0;
}

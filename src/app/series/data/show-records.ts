import { dayOf } from '../../films/data/film-records';
import type {
  Answer,
  Bar,
  Progress,
  SeriesOp,
  SeriesRow,
  SeriesSnapshot,
  ShowRunStatus,
  UserRef,
} from './series-models';

// Per member slot: answer code, series score x10 (0 = none), flags, last activity day, progress.
export const A_NONE = 0;
export const A_YES = 1;
export const A_NO = 2;
export const A_UNSURE = 3;
const ANSWERS: Record<Answer, number> = { none: A_NONE, yes: A_YES, no: A_NO, unsure: A_UNSURE };

export const F_WANT = 1;
export const F_REVIEW = 2;
export const F_EXPLICIT = 4;

export interface ShowRec {
  readonly id: number;
  readonly title: string;
  readonly subtitle: string | null;
  readonly year: number | null;
  readonly poster: string | null;
  readonly imdb: number | null;
  readonly status: ShowRunStatus;
  readonly networks: readonly number[];
  readonly genres: readonly number[];
  readonly seasons: number;
  readonly nextAir: { s: number; e: number; at: string } | null;
  readonly addedAt: number;
  readonly groupAvg: number | null;
  readonly groupN: number;
  readonly comments: number;
  readonly a: Uint8Array;
  readonly s: Uint8Array;
  readonly f: Uint8Array;
  readonly d: Uint16Array;
  readonly p: (Progress | null)[];
  readonly bars: (readonly Bar[] | null)[];
  readonly sortTitle: string;
  readonly letter: string;
}

const ARTICLE = /^(the|a|an|de|het|een|l'|le|la|les|der|die|das) /;

function writeOp(rec: ShowRec, slot: number, op: SeriesOp): void {
  rec.a[slot] = ANSWERS[op.a] ?? A_NONE;
  rec.s[slot] = op.s == null ? 0 : Math.round(op.s * 10);
  rec.f[slot] = (op.w ? F_WANT : 0) | (op.r ? F_REVIEW : 0) | (op.sx ? F_EXPLICIT : 0);
  rec.d[slot] = Math.max(dayOf(op.d), dayOf(op.p?.lastAt));
  rec.p[slot] = op.p?.text || op.p?.seen ? op.p : null;
  rec.bars[slot] = op.bars?.length ? op.bars : null;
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
    status: row.status,
    networks: row.networks,
    genres: row.genres,
    seasons: row.seasons,
    nextAir: row.nextAir ?? null,
    addedAt: dayOf(row.addedAt),
    groupAvg: row.groupAvg ?? null,
    groupN: row.groupN,
    comments: row.comments,
    a: new Uint8Array(slots),
    s: new Uint8Array(slots),
    f: new Uint8Array(slots),
    d: new Uint16Array(slots),
    p: new Array<Progress | null>(slots).fill(null),
    bars: new Array<readonly Bar[] | null>(slots).fill(null),
    sortTitle,
    letter: first >= 'A' && first <= 'Z' ? first : '#',
  };
  for (const op of row.ops) {
    const slot = slotOf.get(op.u);
    if (slot !== undefined) {
      writeOp(rec, slot, op);
    }
  }
  return rec;
}

export interface HydratedShows {
  records: ShowRec[];
  members: UserRef[];
  slotOf: Map<number, number>;
  viewerSlot: number;
}

/** Snapshot rows into records once; your own ops come from the snapshot too (as Films). */
export function hydrateShows(snapshot: SeriesSnapshot, viewerId: number | null): HydratedShows {
  const members = snapshot.members;
  const slotOf = new Map(members.map((m, i) => [m.id, i]));
  const viewerSlot = viewerId == null ? -1 : (slotOf.get(viewerId) ?? -1);
  const records = snapshot.rows.map((row) => recordOf(row, members.length, slotOf));
  return { records, members, slotOf, viewerSlot };
}

/** A copy of the record with one member's op replaced, so its row re-renders. */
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
  writeOp(copy, slot, op);
  return copy;
}

/** Anything for a member in a row: answer, score, progress or wil zien. */
export function hasShowData(r: ShowRec, slot: number): boolean {
  return r.a[slot] !== A_NONE || r.s[slot] > 0 || r.p[slot] !== null || (r.f[slot] & F_WANT) !== 0;
}

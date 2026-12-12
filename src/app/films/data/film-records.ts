import type { Answer, FilmRow, FilmSnapshot, MyTitle, Op, UserRef } from '../../core/api/models';

// Per member slot: answer code, score x10 (0 = none), flags, last activity day.
export const A_NONE = 0;
export const A_YES = 1;
export const A_NO = 2;
export const A_UNSURE = 3;
const ANSWERS: Record<Answer, number> = { none: A_NONE, yes: A_YES, no: A_NO, unsure: A_UNSURE };
const ANSWER_OF: Answer[] = ['none', 'yes', 'no', 'unsure'];

export const F_WANT = 1;
export const F_REVIEW = 2;
export const F_NO_SCORE_OK = 4;

export interface FilmRec {
  readonly id: number;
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
  readonly addedBy: number | null;
  readonly groupAvg: number | null;
  readonly groupN: number;
  readonly comments: number;
  readonly a: Uint8Array;
  readonly s: Uint8Array;
  readonly f: Uint8Array;
  readonly d: Uint16Array;
  readonly sortTitle: string;
  readonly letter: string;
}

const DAY = 86_400_000;
/** "2026-12-12" → days since 1970-01-01. */
export function dayOf(iso: string | null | undefined): number {
  return iso ? Math.floor(Date.parse(iso.slice(0, 10)) / DAY) : 0;
}

export function today(): number {
  return Math.floor(Date.now() / DAY);
}

const ARTICLE = /^(the|a|an|de|het|een|l'|le|la|les|der|die|das) /;

function writeOp(rec: FilmRec, slot: number, op: Op): void {
  rec.a[slot] = ANSWERS[op.a] ?? A_NONE;
  rec.s[slot] = op.s == null ? 0 : Math.round(op.s * 10);
  rec.f[slot] = (op.w ? F_WANT : 0) | (op.r ? F_REVIEW : 0) | (op.noScoreOk ? F_NO_SCORE_OK : 0);
  rec.d[slot] = dayOf(op.d);
}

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
    addedBy: row.addedBy ?? null,
    groupAvg: row.groupAvg ?? null,
    groupN: row.groupN,
    comments: row.comments,
    a: new Uint8Array(slots),
    s: new Uint8Array(slots),
    f: new Uint8Array(slots),
    d: new Uint16Array(slots),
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

export interface Hydrated {
  records: FilmRec[];
  members: UserRef[];
  /** user id → slot in the per-member arrays */
  slotOf: Map<number, number>;
  /** The viewer's slot, -1 when not a visible member. */
  viewerSlot: number;
}

/**
 * Snapshot rows into records once. Your own ops come from the snapshot too: the overlay's `mine`
 * has no title ids yet (contract gap), and every write bumps the snapshot version anyway.
 */
export function hydrateFilms(snapshot: FilmSnapshot, viewerId: number | null): Hydrated {
  const members = snapshot.members;
  const slotOf = new Map(members.map((m, i) => [m.id, i]));
  const viewerSlot = viewerId == null ? -1 : (slotOf.get(viewerId) ?? -1);
  const records = snapshot.rows.map((row) => recordOf(row, members.length, slotOf));
  return { records, members, slotOf, viewerSlot };
}

/** A copy of the record with one member's op replaced (a new object, so its row re-renders). */
export function withOp(rec: FilmRec, slot: number, op: Op): FilmRec {
  const copy: FilmRec = {
    ...rec,
    a: rec.a.slice(),
    s: rec.s.slice(),
    f: rec.f.slice(),
    d: rec.d.slice(),
  };
  writeOp(copy, slot, op);
  return copy;
}

/** Your op for a title as the write responses describe it. */
export function opOf(my: MyTitle, userId: number): Op {
  return {
    u: userId,
    a: my.a,
    s: my.rating?.s ?? null,
    w: my.w,
    r: !!my.rating?.review,
    noScoreOk: my.noScoreOk,
    d: new Date().toISOString().slice(0, 10),
  };
}

/** The op stored in a record slot, back in API form. */
export function opAt(rec: FilmRec, slot: number, userId: number): Op {
  return {
    u: userId,
    a: ANSWER_OF[rec.a[slot]] ?? 'none',
    s: rec.s[slot] ? rec.s[slot] / 10 : null,
    w: !!(rec.f[slot] & F_WANT),
    r: !!(rec.f[slot] & F_REVIEW),
    noScoreOk: !!(rec.f[slot] & F_NO_SCORE_OK),
    d: rec.d[slot] ? new Date(rec.d[slot] * DAY).toISOString().slice(0, 10) : null,
  };
}

import type { Answer, MyTitle, Op, UserRef } from '../../core/api/models';

// Per member slot: answer code, score x10 (0 = none), flags, last activity day. Films and series
// rows both carry `ops: Op[]`, so their records share this packing.
export const A_NONE = 0;
export const A_YES = 1;
export const A_NO = 2;
export const A_UNSURE = 3;
const ANSWERS: Record<Answer, number> = { none: A_NONE, yes: A_YES, no: A_NO, unsure: A_UNSURE };
const ANSWER_OF: Answer[] = ['none', 'yes', 'no', 'unsure'];

export const F_WANT = 1;
export const F_REVIEW = 2;
export const F_NO_SCORE_OK = 4;

/** The part of a list record that holds every member's op, one typed-array slot per member. */
export interface MemberOps {
  readonly id: number;
  readonly a: Uint8Array;
  readonly s: Uint8Array;
  readonly f: Uint8Array;
  readonly d: Uint16Array;
}

/** A snapshot's members as slots, and where you are among them. */
export interface Slots {
  members: UserRef[];
  /** user id → slot in the per-member arrays */
  slotOf: Map<number, number>;
  /** The viewer's slot, -1 when not a visible member. */
  viewerSlot: number;
}

const DAY = 86_400_000;

/** "2026-12-12" → days since 1970-01-01. */
export function dayOf(iso: string | null | undefined): number {
  return iso ? Math.floor(Date.parse(iso.slice(0, 10)) / DAY) : 0;
}

export function today(): number {
  return Math.floor(Date.now() / DAY);
}

export function slotsOf(members: UserRef[], viewerId: number | null): Slots {
  const slotOf = new Map(members.map((m, i) => [m.id, i]));
  const viewerSlot = viewerId === null ? -1 : (slotOf.get(viewerId) ?? -1);
  return { members, slotOf, viewerSlot };
}

/** Empty per-member arrays for `slots` members. */
export function emptyOps(slots: number): Pick<MemberOps, 'a' | 's' | 'f' | 'd'> {
  return {
    a: new Uint8Array(slots),
    s: new Uint8Array(slots),
    f: new Uint8Array(slots),
    d: new Uint16Array(slots),
  };
}

export function writeOp(rec: MemberOps, slot: number, op: Op): void {
  rec.a[slot] = ANSWERS[op.a] ?? A_NONE;
  rec.s[slot] = op.s === null || op.s === undefined ? 0 : Math.round(op.s * 10);
  rec.f[slot] = (op.w ? F_WANT : 0) | (op.r ? F_REVIEW : 0) | (op.noScoreOk ? F_NO_SCORE_OK : 0);
  rec.d[slot] = dayOf(op.d);
}

/** Every op of a row into its member slots (ops of people outside the members are skipped). */
export function writeOps(
  rec: MemberOps,
  ops: readonly Op[],
  slotOf: ReadonlyMap<number, number>,
): void {
  for (const op of ops) {
    const slot = slotOf.get(op.u);
    if (slot !== undefined) {
      writeOp(rec, slot, op);
    }
  }
}

/** A copy of the record with one member's op replaced (a new object, so its row re-renders). */
export function withOp<R extends MemberOps>(rec: R, slot: number, op: Op): R {
  const copy: R = {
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
export function opAt(rec: MemberOps, slot: number, userId: number): Op {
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

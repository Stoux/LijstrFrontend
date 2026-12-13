import type { Period, StatsType as ApiStatsType, TitleCard, UserRef } from '../../core/api/models';

export type StatsPeriod = Period;
export type StatsType = ApiStatsType;

/** The id → card / person maps every stats answer carries. */
export interface Lookups {
  titles: Record<string, TitleCard>;
  users: Record<string, UserRef>;
}

/** A stand-in when a map misses an id, so a block never breaks on one bad row. */
export function titleOf(lookups: Lookups, id: number): TitleCard {
  // `satisfies`: a kind the API doesn't have (it's lowercase) fails the build
  const missing = { id, kind: 'movie', title: '?' } satisfies TitleCard;
  return lookups.titles[id] ?? missing;
}

export function userOf(lookups: Lookups, id: number): UserRef {
  return lookups.users[id] ?? { id, username: '', displayName: '?', initials: '?' };
}

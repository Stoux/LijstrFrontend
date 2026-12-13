import { inject } from '@angular/core';
import { myYir } from '../../core/api/fn/stats/my-yir';
import { myYirYears } from '../../core/api/fn/stats/my-yir-years';
import { CurrentGroup } from '../../core/auth/current-group';
import { preloadAll } from '../../core/preload';

/** The year's call, shared with the page so the route's preload lines up. */
export function yirCall(year: number, group: string | null) {
  return [myYir, { year, group: group ?? undefined }] as const;
}

/** `/jaar(/:year)` opens on its first card: the years, then that year (the newest without one). */
export const preloadYir = preloadAll((preload, route) => {
  const group = inject(CurrentGroup).slug();
  const asked = Number(route.paramMap.get('year'));
  const years = preload.start(myYirYears, {});
  const year =
    asked > 0
      ? preload.start(...yirCall(asked, group))
      : years.then((ys) => (ys[0] ? preload.start(...yirCall(ys[0].year, group)) : undefined));
  return [years, year];
});

/** `/jaar/alle` */
export const preloadYirYears = preloadAll((preload) => [preload.start(myYirYears, {})]);

import { inject } from '@angular/core';
import type { ActivatedRouteSnapshot } from '@angular/router';
import { getEpisode } from '../core/api/fn/series/get-episode';
import { getSeason } from '../core/api/fn/series/get-season';
import { getShow } from '../core/api/fn/series/get-show';
import { CurrentGroup } from '../core/auth/current-group';
import { preload, preloadAll } from '../core/preload';
import { firstRows } from '../shared/data/group-list-store';
import { ShowStore } from './data/show-store';

/** The group the series pages ask for; a public group's pages load as before. */
function group(): string | undefined | null {
  const current = inject(CurrentGroup);
  return current.isPublic ? null : (current.slug() ?? undefined);
}

const num = (route: ActivatedRouteSnapshot, key: string) => Number(route.paramMap.get(key));

/** The list opens filled in: its first rows (memory, device cache or the API's head). */
export const preloadSeriesList = preloadAll(() => {
  const slug = inject(CurrentGroup).slug();
  return slug ? [firstRows(inject(ShowStore), slug)] : [];
});

/** Same params as SeriesApi, so the pages take these calls. */
export const preloadShow = preload(getShow, (route) => {
  const g = group();
  return g === null ? null : { id: num(route, 'id'), group: g };
});

export const preloadSeason = preload(getSeason, (route) => {
  const g = group();
  return g === null ? null : { id: num(route, 'id'), n: num(route, 'n'), group: g };
});

export const preloadEpisode = preload(getEpisode, (route) => {
  const g = group();
  return g === null ? null : { id: num(route, 'ep'), group: g };
});

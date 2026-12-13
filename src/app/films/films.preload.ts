import { getPerson } from '../core/api/fn/films/get-person';
import { getWatchlist } from '../core/api/fn/films/get-watchlist';
import { apiContext } from '../core/http/api-context';
import { inject } from '@angular/core';
import { CurrentGroup } from '../core/auth/current-group';
import { preload, preloadAll } from '../core/preload';
import { firstRows } from '../shared/data/group-list-store';
import { FilmStore } from './data/film-store';

/** The list opens filled in: its first rows (memory, device cache or the API's head). */
export const preloadFilmList = preloadAll(() => {
  const slug = inject(CurrentGroup).slug();
  return slug ? [firstRows(inject(FilmStore), slug)] : [];
});

export const personContext = () => apiContext({ inline: ['service_unavailable', 'not_found'] });

export const preloadPerson = preload(
  getPerson,
  (route) => ({ tmdbId: Number(route.paramMap.get('tmdbId')) }),
  personContext,
);

export const preloadWatchlist = preload(getWatchlist, () => ({}));

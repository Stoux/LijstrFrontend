import { inject } from '@angular/core';
import { discoverFilms } from '../../core/api/fn/films/discover-films';
import { discoverShows } from '../../core/api/fn/films/discover-shows';
import { Auth } from '../../core/auth/auth';
import { CurrentGroup } from '../../core/auth/current-group';
import { apiContext } from '../../core/http/api-context';
import { preloadAll } from '../../core/preload';
import { ShowStore } from '../../series/data/show-store';
import { firstRows } from '../../shared/data/group-list-store';
import { FilmStore } from '../data/film-store';

export const TMDB_SHELVES = ['trending', 'popular', 'upcoming', 'top'] as const;

/** One TMDB shelf's call, shared with the page so the route's preload lines up. */
export const shelfCall = (shelf: (typeof TMDB_SHELVES)[number]) =>
  [discoverFilms, { shelf }] as const;
/** TMDB off (no key, down) says so on the page. */
export const shelfContext = () => apiContext({ inline: ['service_unavailable'] });

/** Nieuw op NL-diensten, from our own catalog: films and series apart. */
export const NEW_ON = 'providers';
export const newFilmsCall = () => [discoverFilms, { shelf: NEW_ON }] as const;
export const newShowsCall = () => [discoverShows, { shelf: NEW_ON }] as const;

/** Ontdek opens with its shelves: the TMDB ones and the group's lists' first rows. */
export const preloadDiscover = preloadAll((preload, route) => {
  const auth = inject(Auth);
  const slug = inject(CurrentGroup).slug();
  const soort = route.queryParamMap.get('soort');
  const films = auth.can('movies') && (soort !== 'series' || !auth.can('shows'));
  const shows = auth.can('shows') && (soort !== 'films' || !auth.can('movies'));
  const calls: Promise<unknown>[] = [];
  if (films) {
    calls.push(...TMDB_SHELVES.map((s) => preload.start(...shelfCall(s), shelfContext())));
    calls.push(preload.start(...newFilmsCall()));
    if (slug) calls.push(firstRows(inject(FilmStore), slug));
  }
  if (shows) {
    calls.push(preload.start(...newShowsCall()));
    if (slug) calls.push(firstRows(inject(ShowStore), slug));
  }
  return calls;
});

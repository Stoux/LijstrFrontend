import { inject } from '@angular/core';
import { getProfileFilms } from '../../core/api/fn/films/get-profile-films';
import { getProfileShows } from '../../core/api/fn/series/get-profile-shows';
import { Auth } from '../../core/auth/auth';
import { apiContext } from '../../core/http/api-context';
import { preloadAll } from '../../core/preload';

/** A profile's two views, shared with its films part so the route's preload lines up. */
export const profileFilmsCall = (username: string) => [getProfileFilms, { username }] as const;
export const profileShowsCall = (username: string) => [getProfileShows, { username }] as const;
/** A private or unknown profile says so in place. */
export const profileContext = () => apiContext({ inline: ['not_found'] });

/** `/account` and `/profiel/:username` open with their films and series in. */
export const preloadProfile = preloadAll((preload, route) => {
  const auth = inject(Auth);
  const username = route.paramMap.get('username') ?? auth.me()?.username;
  if (!username) return [];
  const calls: Promise<unknown>[] = [
    preload.start(...profileFilmsCall(username), profileContext()),
  ];
  if (auth.can('shows')) {
    calls.push(preload.start(...profileShowsCall(username), profileContext()));
  }
  return calls;
});

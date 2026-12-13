import { inject } from '@angular/core';
import type { Routes } from '@angular/router';
import { watchTogether } from '../core/api/fn/movie-night/watch-together';
import { CurrentGroup } from '../core/auth/current-group';
import { preloadAll } from '../core/preload';
import { FilmStore } from '../films/data/film-store';
import { firstRows } from '../shared/data/group-list-store';
import { preloadNight } from './data/night-session';
import { MovienightPage } from './movienight-page';
import { movienightScope as scope } from './movienight-scope';

const night = () => import('./night/night-page').then((m) => m.NightPage);

/** Samen kijken opens on its overlap (just you) with the group's members to pick from. */
const preloadTogether = preloadAll((preload) => {
  const slug = inject(CurrentGroup).slug();
  const calls: Promise<unknown>[] = [preload.start(watchTogether, { users: [] })];
  if (slug) calls.push(firstRows(inject(FilmStore), slug));
  return calls;
});

/** `/filmavond` (start or join) and `/filmavond/:code` (the night), logged in. */
export default [
  {
    path: '',
    providers: [scope],
    children: [
      { path: '', title: 'nav.movienight', component: MovienightPage },
      {
        path: ':code',
        title: 'nav.movienight',
        resolve: { ready: preloadNight },
        loadComponent: night,
      },
    ],
  },
] satisfies Routes;

/** `/filmavond/:code` for a visitor without an account: joins as a guest with a name. */
export const guestNightRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [{ path: ':code', title: 'nav.movienight', loadComponent: night }],
  },
];

/** `/samen-kijken` */
export const togetherRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [
      {
        path: '',
        title: 'nav.together',
        resolve: { ready: preloadTogether },
        loadComponent: () => import('./together/together-page').then((m) => m.TogetherPage),
      },
    ],
  },
];

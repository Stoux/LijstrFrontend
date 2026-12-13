import type { Routes } from '@angular/router';
import { logScope } from '../shared/log/log.scope';
import { filmsScope } from './films.routes';
import { preloadTitle } from './title/title.preload';

/** `/film/:id`: a film as its own page (deep links, everything past the list's first hop). */
export default [
  {
    path: '',
    providers: [filmsScope],
    children: [
      {
        path: ':id',
        title: 'nav.films',
        resolve: { preloaded: preloadTitle },
        loadComponent: () => import('./title/title-page').then((m) => m.TitlePage),
      },
      {
        path: ':id/loggen',
        title: 'nav.films',
        providers: [logScope],
        data: { kind: 'movie' },
        loadComponent: () => import('../shared/log/log-page').then((m) => m.LogPage),
      },
    ],
  },
] satisfies Routes;

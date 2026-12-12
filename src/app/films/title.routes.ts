import type { Routes } from '@angular/router';
import { filmsScope } from './films.routes';

/** `/film/:id`: a film as its own page (deep links, everything past the list's first hop). */
export default [
  {
    path: '',
    providers: [filmsScope],
    children: [
      {
        path: ':id',
        title: 'nav.films',
        loadComponent: () => import('./title/title-page').then((m) => m.TitlePage),
      },
      {
        path: ':id/loggen',
        title: 'nav.films',
        loadComponent: () => import('./log/log-page').then((m) => m.LogPage),
      },
    ],
  },
] satisfies Routes;

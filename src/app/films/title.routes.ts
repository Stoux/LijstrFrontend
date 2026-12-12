import type { Routes } from '@angular/router';
import { filmsScope } from './films.routes';

/** `/film/:id`: a film as its own page (deep links, everything past the list's first hop). */
export default [
  {
    path: ':id',
    providers: [filmsScope],
    children: [
      {
        path: '',
        title: 'nav.films',
        loadComponent: () => import('./title/title-page').then((m) => m.TitlePage),
      },
    ],
  },
] satisfies Routes;

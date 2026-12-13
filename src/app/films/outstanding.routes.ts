import type { Routes } from '@angular/router';
import { preloadOutstanding } from './films.preload';
import { filmsScope } from './films.routes';

export default [
  {
    path: '',
    providers: [filmsScope],
    title: 'nav.outstanding',
    resolve: { ready: preloadOutstanding },
    loadComponent: () => import('./outstanding/outstanding-page').then((m) => m.OutstandingPage),
  },
] satisfies Routes;

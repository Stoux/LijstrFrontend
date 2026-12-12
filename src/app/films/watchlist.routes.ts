import type { Routes } from '@angular/router';
import { filmsScope } from './films.routes';

export default [
  {
    path: '',
    providers: [filmsScope],
    title: 'nav.watchlist',
    loadComponent: () => import('./watchlist/watchlist-page').then((m) => m.WatchlistPage),
  },
] satisfies Routes;

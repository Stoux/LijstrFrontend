import type { Routes } from '@angular/router';
import { preloadWatchlist } from './films.preload';
import { filmsScope } from './films.routes';

export default [
  {
    path: '',
    providers: [filmsScope],
    title: 'nav.watchlist',
    resolve: { ready: preloadWatchlist },
    loadComponent: () => import('./watchlist/watchlist-page').then((m) => m.WatchlistPage),
  },
] satisfies Routes;

import type { Routes } from '@angular/router';
import { preloadPerson } from './films.preload';
import { preloadDiscover } from './hits/discover.preload';
import { filmsScope } from './films.routes';

export const searchRoutes: Routes = [
  {
    path: '',
    providers: [filmsScope],
    title: 'nav.search',
    loadComponent: () => import('./hits/search-page').then((m) => m.SearchPage),
  },
];

export const personRoutes: Routes = [
  {
    path: ':tmdbId',
    providers: [filmsScope],
    title: 'nav.person',
    resolve: { ready: preloadPerson },
    loadComponent: () => import('./person/person-page').then((m) => m.PersonPage),
  },
];

export const discoverRoutes: Routes = [
  {
    path: '',
    providers: [filmsScope],
    title: 'nav.discover',
    resolve: { ready: preloadDiscover },
    loadComponent: () => import('./hits/discover-page').then((m) => m.DiscoverPage),
  },
];

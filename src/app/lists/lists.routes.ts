import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { filmsScope } from '../films/films.routes';
import { ListsPage } from './lists-page';
import { preloadList, preloadLists } from './lists.preload';

export default [
  {
    path: '',
    providers: [
      featureScope('lists', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
      // adding a TMDB title reuses the films hits (their messages live in the films scope)
      filmsScope,
    ],
    children: [
      { path: '', title: 'nav.lists', resolve: { ready: preloadLists }, component: ListsPage },
      {
        path: ':id',
        title: 'nav.lists',
        resolve: { ready: preloadList },
        loadComponent: () => import('./list-page').then((m) => m.ListPage),
      },
    ],
  },
] satisfies Routes;

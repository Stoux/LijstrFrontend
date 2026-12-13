import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { preloadFilmList } from './films.preload';
import { FilmsPage } from './list/films-page';
import { preloadTitle } from './title/title.preload';

export const filmsScope = featureScope('films', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

export default [
  {
    path: '',
    providers: [filmsScope],
    children: [
      {
        path: '',
        title: 'nav.films',
        resolve: { ready: preloadFilmList },
        component: FilmsPage,
        // a title opens on top of the list (first hop); the list keeps its scroll
        children: [
          {
            path: ':id',
            data: { keepScroll: true },
            resolve: { preloaded: preloadTitle },
            loadComponent: () => import('./title/title-overlay').then((m) => m.TitleOverlay),
          },
        ],
      },
    ],
  },
] satisfies Routes;

import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { FilmsPage } from './list/films-page';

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
        component: FilmsPage,
        // a title opens on top of the list (first hop); the list keeps its scroll
        children: [
          {
            path: ':id',
            data: { keepScroll: true },
            loadComponent: () => import('./title/title-overlay').then((m) => m.TitleOverlay),
          },
        ],
      },
    ],
  },
] satisfies Routes;

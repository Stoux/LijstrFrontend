import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { SeriesPage } from './list/series-page';

export const seriesScope = featureScope('series', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

export default [
  {
    path: '',
    providers: [seriesScope],
    children: [
      {
        path: ':id/seizoen/:n',
        title: 'nav.series',
        loadComponent: () => import('./season/season-page').then((m) => m.SeasonPage),
      },
      {
        path: ':id/aflevering/:ep',
        title: 'nav.series',
        loadComponent: () => import('./episode/episode-page').then((m) => m.EpisodePage),
      },
      {
        path: '',
        title: 'nav.series',
        component: SeriesPage,
        // a show opens on top of the list (first hop); the list keeps its scroll
        children: [
          {
            path: ':id',
            data: { keepScroll: true },
            loadComponent: () => import('./show/show-overlay').then((m) => m.ShowOverlay),
          },
        ],
      },
    ],
  },
] satisfies Routes;

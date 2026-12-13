import type { Routes } from '@angular/router';
import { logScope } from '../shared/log/log.scope';
import { SeriesPage } from './list/series-page';
import { seriesScope } from './series-scope';
import { preloadEpisode, preloadSeason, preloadSeriesList, preloadShow } from './series.preload';

export default [
  {
    path: '',
    providers: [seriesScope],
    children: [
      {
        path: ':id/seizoen/:n',
        title: 'nav.series',
        resolve: { preloaded: preloadSeason, preloadedShow: preloadShow },
        loadComponent: () => import('./season/season-page').then((m) => m.SeasonPage),
      },
      {
        path: ':id/aflevering/:ep',
        title: 'nav.series',
        resolve: { preloaded: preloadEpisode, preloadedShow: preloadShow },
        loadComponent: () => import('./episode/episode-page').then((m) => m.EpisodePage),
      },
      {
        // the shared log flow; ?s=N rates a season, ?stop=1 is "cijfer tot nu" when stopping
        path: ':id/loggen',
        title: 'nav.series',
        providers: [logScope],
        data: { kind: 'show' },
        loadComponent: () => import('../shared/log/log-page').then((m) => m.LogPage),
      },
      {
        path: '',
        title: 'nav.series',
        resolve: { ready: preloadSeriesList },
        component: SeriesPage,
        // a show opens on top of the list (first hop); the list keeps its scroll
        children: [
          {
            path: ':id',
            data: { keepScroll: true },
            resolve: { preloaded: preloadShow },
            loadComponent: () => import('./show/show-overlay').then((m) => m.ShowOverlay),
          },
        ],
      },
    ],
  },
] satisfies Routes;

import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { HomePage } from './home-page';
import { preloadHome } from './home.preload';

export default [
  {
    path: '',
    providers: [
      featureScope('home', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
    ],
    children: [
      { path: '', title: 'nav.home', resolve: { ready: preloadHome }, component: HomePage },
    ],
  },
] satisfies Routes;

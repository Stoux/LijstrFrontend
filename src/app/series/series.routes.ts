import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { SeriesPage } from './series-page';

export default [
  {
    path: '',
    providers: [
      featureScope('series', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
    ],
    children: [{ path: '', title: 'nav.series', component: SeriesPage }],
  },
] satisfies Routes;

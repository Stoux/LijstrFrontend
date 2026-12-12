import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { FilmsPage } from './films-page';

export default [
  {
    path: '',
    providers: [
      featureScope('films', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
    ],
    children: [{ path: '', title: 'nav.films', component: FilmsPage }],
  },
] satisfies Routes;

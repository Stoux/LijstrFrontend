import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { MovienightPage } from './movienight-page';

export default [
  {
    path: '',
    providers: [
      featureScope('movienight', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
    ],
    children: [{ path: '', title: 'nav.movienight', component: MovienightPage }],
  },
] satisfies Routes;

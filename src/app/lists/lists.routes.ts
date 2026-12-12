import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { ListsPage } from './lists-page';

export default [
  {
    path: '',
    providers: [
      featureScope('lists', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
    ],
    children: [{ path: '', title: 'nav.lists', component: ListsPage }],
  },
] satisfies Routes;

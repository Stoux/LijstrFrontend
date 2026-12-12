import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { AdminPage } from './admin-page';

export default [
  {
    path: '',
    providers: [
      featureScope('admin', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
    ],
    children: [{ path: '', title: 'nav.admin', component: AdminPage }],
  },
] satisfies Routes;

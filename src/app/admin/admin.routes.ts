import type { Routes } from '@angular/router';
import { requirePermission } from '../core/auth/guards';
import { featureScope } from '../core/i18n/i18n';
import { AdminPage } from './admin-page';
import { preloadAdmin } from './admin.preload';

export default [
  {
    path: '',
    canActivate: [requirePermission('admin')],
    providers: [
      featureScope('admin', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
    ],
    children: [
      { path: '', title: 'nav.admin', resolve: { ready: preloadAdmin }, component: AdminPage },
      {
        path: ':section',
        title: 'nav.admin',
        resolve: { ready: preloadAdmin },
        component: AdminPage,
      },
    ],
  },
] satisfies Routes;

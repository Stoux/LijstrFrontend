import type { Routes } from '@angular/router';
import { requirePermission } from '../core/auth/guards';
import { integrationsScope } from './integrations-scope';

/** /instellingen/integraties: your own connections (the `integrations` permission). */
export default [
  {
    path: '',
    providers: [integrationsScope],
    canActivate: [requirePermission('integrations')],
    children: [
      {
        path: '',
        title: 'nav.integrations',
        loadComponent: () => import('./connections-page').then((m) => m.ConnectionsPage),
      },
      {
        path: 'nieuw',
        title: 'nav.integrations',
        loadComponent: () => import('./new-connection').then((m) => m.NewConnection),
      },
      {
        path: ':id',
        title: 'nav.integrations',
        loadComponent: () => import('./edit-connection').then((m) => m.EditConnection),
      },
    ],
  },
] satisfies Routes;

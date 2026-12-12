import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { IntegrationsPage } from './integrations-page';

export default [
  {
    path: '',
    providers: [
      featureScope('integrations', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
    ],
    children: [{ path: '', title: 'nav.integrations', component: IntegrationsPage }],
  },
] satisfies Routes;

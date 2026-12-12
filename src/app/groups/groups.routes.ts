import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { GroupPage } from './group-page';

export default [
  {
    path: '',
    providers: [
      featureScope('groups', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
    ],
    children: [{ path: ':slug', title: 'nav.group', component: GroupPage }],
  },
] satisfies Routes;

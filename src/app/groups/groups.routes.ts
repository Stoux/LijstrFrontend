import type { Routes } from '@angular/router';
import { CurrentGroup, PublicGroup } from '../core/auth/current-group';
import { featureScope } from '../core/i18n/i18n';
import { GroupHost } from './group-host';
import { GroupPage } from './group-page';

/** `/groep/:slug` plus its read-only lists; everything under it sees that group. */
export default [
  {
    path: '',
    providers: [
      featureScope('groups', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
    ],
    children: [
      {
        path: ':slug',
        component: GroupHost,
        providers: [PublicGroup, { provide: CurrentGroup, useExisting: PublicGroup }],
        children: [
          { path: '', title: 'nav.group', component: GroupPage },
          { path: 'films', loadChildren: () => import('../films/films.routes') },
          { path: 'series', loadChildren: () => import('../series/series.routes') },
        ],
      },
    ],
  },
] satisfies Routes;

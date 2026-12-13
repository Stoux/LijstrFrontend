import type { Routes } from '@angular/router';
import { CurrentGroup, PublicGroup, VisitorGroup } from '../core/auth/current-group';
import { LAUNCH_GROUP_SLUG } from '../core/config';
import { featureScope } from '../core/i18n/i18n';
import { GroupHost } from './group-host';
import { GroupPage } from './group-page';

const groupsScope = featureScope('groups', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});
const films = () => import('../films/films.routes');
const series = () => import('../series/series.routes');

/** A visitor's app: the launch group's public lists at `/films` and `/series`, the rest logs in. */
export const visitorRoutes: Routes = [
  {
    path: '',
    component: GroupHost,
    data: { slug: LAUNCH_GROUP_SLUG },
    providers: [
      groupsScope,
      VisitorGroup,
      { provide: PublicGroup, useExisting: VisitorGroup },
      { provide: CurrentGroup, useExisting: VisitorGroup },
    ],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'films' },
      { path: 'films', loadChildren: films },
      { path: 'series', loadChildren: series },
    ],
  },
];

/** `/groep/:slug` plus its read-only lists; everything under it sees that group. */
export default [
  {
    path: '',
    providers: [groupsScope],
    children: [
      {
        path: ':slug',
        component: GroupHost,
        providers: [PublicGroup, { provide: CurrentGroup, useExisting: PublicGroup }],
        children: [
          { path: '', title: 'nav.group', component: GroupPage },
          { path: 'films', loadChildren: films },
          { path: 'series', loadChildren: series },
        ],
      },
    ],
  },
] satisfies Routes;

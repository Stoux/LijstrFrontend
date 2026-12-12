import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { StatsPage } from './stats-page';
import { YearPage } from './year-page';

const scope = featureScope('stats', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

export const statsRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [
      { path: '', title: 'nav.stats', component: StatsPage, data: { scope: 'personal' } },
      { path: 'groep', title: 'nav.stats', component: StatsPage, data: { scope: 'group' } },
    ],
  },
];

export const yearRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [{ path: '', title: 'nav.year', component: YearPage }],
  },
];

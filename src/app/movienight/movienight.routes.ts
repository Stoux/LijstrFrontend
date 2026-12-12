import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { MovienightPage } from './movienight-page';

const scope = featureScope('movienight', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

const night = () => import('./night/night-page').then((m) => m.NightPage);

/** `/filmavond` (start or join) and `/filmavond/:code` (the night), logged in. */
export default [
  {
    path: '',
    providers: [scope],
    children: [
      { path: '', title: 'nav.movienight', component: MovienightPage },
      { path: ':code', title: 'nav.movienight', loadComponent: night },
    ],
  },
] satisfies Routes;

/** `/filmavond/:code` for a visitor without an account: joins as a guest with a name. */
export const guestNightRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [{ path: ':code', title: 'nav.movienight', loadComponent: night }],
  },
];

/** `/samen-kijken` */
export const togetherRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [
      {
        path: '',
        title: 'nav.together',
        loadComponent: () => import('./together/together-page').then((m) => m.TogetherPage),
      },
    ],
  },
];

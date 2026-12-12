import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { filmsScope } from '../films/films.routes';
import { SettingsPage } from './settings/settings-page';

const scope = featureScope('account', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

/** "Ik": your profile (films part for now, series in M4). */
export const accountRoutes: Routes = [
  {
    path: '',
    providers: [scope, filmsScope],
    children: [
      {
        path: '',
        title: 'nav.account',
        loadComponent: () => import('../films/profile/profile-page').then((m) => m.ProfilePage),
      },
    ],
  },
];

/** /profiel/:username: someone's profile (yours too, same as /account). */
export const profileRoutes: Routes = [
  {
    path: ':username',
    providers: [filmsScope],
    title: 'nav.profile',
    loadComponent: () => import('../films/profile/profile-page').then((m) => m.ProfilePage),
  },
];

/** /instellingen and /instellingen/<section> */
export const settingsRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [
      { path: '', title: 'nav.settings', component: SettingsPage },
      { path: ':section', title: 'nav.settings', component: SettingsPage },
    ],
  },
];

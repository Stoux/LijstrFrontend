import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { AccountPage } from './account-page';
import { SettingsPage } from './settings/settings-page';

const scope = featureScope('account', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

/** "Ik": the profile lands here later (M3); for now a placeholder. */
export const accountRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [{ path: '', title: 'nav.account', component: AccountPage }],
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

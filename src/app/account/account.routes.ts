import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { AccountPage } from './account-page';
import { LoginPage } from './login-page';

const scope = featureScope('account', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

export const accountRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [{ path: '', title: 'nav.account', component: AccountPage }],
  },
];

export const loginRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [{ path: '', title: 'nav.login', component: LoginPage }],
  },
];

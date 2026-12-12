import type { Routes } from '@angular/router';
import { guestOnly } from '../../core/auth/guards';
import { featureScope } from '../../core/i18n/i18n';
import { AuthLayout } from './auth-layout';
import { ForgotPage } from './forgot-page';
import { InviteEntryPage } from './invite-entry-page';
import { InvitePage } from './invite-page';
import { LoginPage } from './login-page';
import { ResetPage } from './reset-page';

const scope = featureScope('account', {
  nl: () => import('../i18n/nl.json'),
  en: () => import('../i18n/en.json'),
});

function guestPage(children: Routes): Routes {
  return [{ path: '', component: AuthLayout, providers: [scope], children }];
}

export const loginRoutes = guestPage([
  { path: '', title: 'nav.login', canActivate: [guestOnly], component: LoginPage },
]);

export const forgotRoutes = guestPage([
  { path: '', title: 'nav.forgot', canActivate: [guestOnly], component: ForgotPage },
]);

/** The link in the reset mail: /nieuw-wachtwoord/<token> */
export const resetRoutes = guestPage([
  { path: ':token', title: 'nav.reset', component: ResetPage },
]);

/** Invite links: /uitnodiging/<token>. Logged-in users can accept for their account. */
export const inviteRoutes = guestPage([
  { path: '', title: 'nav.invite', component: InviteEntryPage },
  { path: ':token', title: 'nav.invite', component: InvitePage },
]);

import type { Routes } from '@angular/router';
import { FORBIDDEN_PATH, loggedIn, requireLogin, requirePermission } from './core/auth/guards';
import { ERROR_PATH } from './core/errors/error-reporting';
import { devRoutes } from './dev/dev.routes';
import { PublicLayout } from './shell/public-layout';
import { Shell } from './shell/shell';
// eager: it must open when a lazy chunk can't be loaded
import { ErrorPage } from './system/error-page';

const movies = [requirePermission('movies')];
const shows = [requirePermission('shows')];
const auth = () => import('./account/auth/auth.routes');
const groups = () => import('./groups/groups.routes');
const about = () => import('./system/about-page').then((m) => m.AboutPage);

// URLs are Dutch (user-facing), see the route column of the M0 contract. Matching order matters:
// guest pages, then the app (logged in), then the landing page, then pages visitors may see;
// anything else sends a visitor to the login page and back.
export const routes: Routes = [
  { path: 'login', loadChildren: () => auth().then((m) => m.loginRoutes) },
  { path: 'wachtwoord-vergeten', loadChildren: () => auth().then((m) => m.forgotRoutes) },
  { path: 'nieuw-wachtwoord', loadChildren: () => auth().then((m) => m.resetRoutes) },
  { path: 'uitnodiging', loadChildren: () => auth().then((m) => m.inviteRoutes) },
  {
    path: 'welkom',
    canMatch: [loggedIn],
    loadChildren: () => import('./onboarding/onboarding.routes'),
  },
  {
    path: '',
    component: Shell,
    canMatch: [loggedIn],
    children: [
      { path: '', pathMatch: 'full', loadChildren: () => import('./home/home.routes') },
      { path: 'films', canActivate: movies, loadChildren: () => import('./films/films.routes') },
      { path: 'film', canActivate: movies, loadChildren: () => import('./films/title.routes') },
      { path: 'series', canActivate: shows, loadChildren: () => import('./series/series.routes') },
      { path: 'lijsten', loadChildren: () => import('./lists/lists.routes') },
      {
        path: 'feed',
        loadChildren: () => import('./social/social.routes').then((m) => m.feedRoutes),
      },
      {
        path: 'inbox',
        loadChildren: () => import('./social/social.routes').then((m) => m.inboxRoutes),
      },
      {
        path: 'vergelijken',
        loadChildren: () => import('./social/social.routes').then((m) => m.compareRoutes),
      },
      {
        path: 'stats',
        loadChildren: () => import('./stats/stats.routes').then((m) => m.statsRoutes),
      },
      {
        path: 'jaar',
        loadChildren: () => import('./stats/stats.routes').then((m) => m.yearRoutes),
      },
      {
        path: 'instellingen/integraties',
        loadChildren: () => import('./integrations/integrations.routes'),
      },
      {
        path: 'instellingen',
        loadChildren: () => import('./account/account.routes').then((m) => m.settingsRoutes),
      },
      { path: 'filmavond', loadChildren: () => import('./movienight/movienight.routes') },
      {
        path: 'samen-kijken',
        loadChildren: () => import('./movienight/movienight.routes').then((m) => m.togetherRoutes),
      },
      { path: 'admin', loadChildren: () => import('./admin/admin.routes') },
      {
        path: 'account',
        loadChildren: () => import('./account/account.routes').then((m) => m.accountRoutes),
      },
      {
        path: 'profiel',
        loadChildren: () => import('./account/account.routes').then((m) => m.profileRoutes),
      },
      { path: 'groep', loadChildren: groups },
      { path: 'openstaand', loadChildren: () => import('./films/outstanding.routes') },
      { path: 'wil-zien', loadChildren: () => import('./films/watchlist.routes') },
      {
        path: 'ontdek',
        loadChildren: () => import('./films/hits.routes').then((m) => m.discoverRoutes),
      },
      {
        path: 'zoeken',
        loadChildren: () => import('./films/hits.routes').then((m) => m.searchRoutes),
      },
      {
        path: 'persoon',
        loadChildren: () => import('./films/hits.routes').then((m) => m.personRoutes),
      },
      { path: 'kalender', loadChildren: () => import('./series/calendar.routes') },
      { path: 'over', title: 'nav.about', loadComponent: about },
      ...devRoutes,
      { path: ERROR_PATH.slice(1), title: 'nav.error', component: ErrorPage },
      {
        path: FORBIDDEN_PATH.slice(1),
        title: 'nav.forbidden',
        loadComponent: () => import('./system/forbidden-page').then((m) => m.ForbiddenPage),
      },
      {
        path: '**',
        title: 'nav.notFound',
        loadComponent: () => import('./system/not-found-page').then((m) => m.NotFoundPage),
      },
    ],
  },
  {
    path: '',
    pathMatch: 'full',
    title: 'nav.welcome',
    loadComponent: () => import('./home/landing-page').then((m) => m.LandingPage),
  },
  {
    path: '',
    component: PublicLayout,
    children: [
      { path: 'groep', loadChildren: groups },
      { path: 'over', title: 'nav.about', loadComponent: about },
      { path: ERROR_PATH.slice(1), title: 'nav.error', component: ErrorPage },
      // a movie night link opened without an account: join as a guest
      {
        path: 'filmavond',
        loadChildren: () =>
          import('./movienight/movienight.routes').then((m) => m.guestNightRoutes),
      },
    ],
  },
  { path: '**', canActivate: [requireLogin], children: [] },
];

import type { Routes } from '@angular/router';
import { FORBIDDEN_PATH, SESSION_EXPIRED_PATH } from './core/http/error.interceptor';
import { Shell } from './shell/shell';

const placeholder = () =>
  import('./shared/ui/route-placeholder-page').then((m) => m.RoutePlaceholderPage);

// URLs are Dutch (user-facing), see the route column of the M0 contract.
export const routes: Routes = [
  {
    path: 'login',
    loadChildren: () => import('./account/account.routes').then((m) => m.loginRoutes),
  },
  { path: 'groep', loadChildren: () => import('./groups/groups.routes') },
  {
    path: '',
    component: Shell,
    children: [
      { path: '', pathMatch: 'full', loadChildren: () => import('./home/home.routes') },
      { path: 'films', loadChildren: () => import('./films/films.routes') },
      { path: 'series', loadChildren: () => import('./series/series.routes') },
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
      { path: 'filmavond', loadChildren: () => import('./movienight/movienight.routes') },
      { path: 'admin', loadChildren: () => import('./admin/admin.routes') },
      {
        path: 'account',
        loadChildren: () => import('./account/account.routes').then((m) => m.accountRoutes),
      },
      // nav items from the prototype that no feature owns yet
      { path: 'openstaand', title: 'nav.outstanding', loadComponent: placeholder },
      { path: 'ontdek', title: 'nav.discover', loadComponent: placeholder },
      { path: 'kalender', title: 'nav.calendar', loadComponent: placeholder },
      { path: 'zoeken', title: 'nav.search', loadComponent: placeholder },
      {
        path: 'over',
        title: 'nav.about',
        loadComponent: () => import('./system/about-page').then((m) => m.AboutPage),
      },
      {
        path: FORBIDDEN_PATH.slice(1),
        title: 'nav.forbidden',
        loadComponent: () => import('./system/forbidden-page').then((m) => m.ForbiddenPage),
      },
      {
        path: SESSION_EXPIRED_PATH.slice(1),
        title: 'nav.sessionExpired',
        loadComponent: () =>
          import('./system/session-expired-page').then((m) => m.SessionExpiredPage),
      },
      {
        path: '**',
        title: 'nav.notFound',
        loadComponent: () => import('./system/not-found-page').then((m) => m.NotFoundPage),
      },
    ],
  },
];

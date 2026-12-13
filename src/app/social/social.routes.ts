import type { Routes } from '@angular/router';
import { requirePermission } from '../core/auth/guards';
import { ComparePage } from './compare/compare-page';
import { FeedPage } from './feed/feed-page';
import { InboxPage } from './inbox/inbox-page';
import { seriesScope } from '../series/series-scope';
import { socialScope } from './social-scope';
import { preloadCompare, preloadFeed, preloadInbox } from './social.preload';

export const feedRoutes: Routes = [
  {
    path: '',
    providers: [socialScope],
    children: [
      { path: '', title: 'nav.feed', resolve: { ready: preloadFeed }, component: FeedPage },
    ],
  },
];

export const inboxRoutes: Routes = [
  {
    path: '',
    // series: the check-in sheet behind "Gezien" on new episodes
    providers: [socialScope, seriesScope],
    children: [
      { path: '', title: 'nav.inbox', resolve: { ready: preloadInbox }, component: InboxPage },
    ],
  },
];

/** Compare is films only in v1. */
export const compareRoutes: Routes = [
  {
    path: '',
    providers: [socialScope],
    canActivate: [requirePermission('movies')],
    children: [
      {
        path: '',
        title: 'nav.compare',
        resolve: { ready: preloadCompare },
        component: ComparePage,
      },
      {
        path: ':username',
        title: 'nav.compare',
        resolve: { ready: preloadCompare },
        component: ComparePage,
      },
    ],
  },
];

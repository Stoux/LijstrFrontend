import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { FeedPage } from './feed-page';
import { InboxPage } from './inbox-page';

const scope = featureScope('social', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

export const feedRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [{ path: '', title: 'nav.feed', component: FeedPage }],
  },
];

export const inboxRoutes: Routes = [
  {
    path: '',
    providers: [scope],
    children: [{ path: '', title: 'nav.inbox', component: InboxPage }],
  },
];

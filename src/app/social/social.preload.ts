import { inject } from '@angular/core';
import { feedSummary } from '../core/api/fn/social/feed-summary';
import { CurrentGroup } from '../core/auth/current-group';
import { preloadAll } from '../core/preload';
import { SocialApi } from './data/social-api';

/** The unfiltered feed and its counts; `?types=` (review history) loads as before. */
export const preloadFeed = preloadAll((preload, route) => {
  const group = inject(CurrentGroup).slug();
  if (!group) return [];
  const calls: Promise<unknown>[] = [preload.start(feedSummary, { group })];
  if (!route.queryParamMap.get('types')) {
    calls.push(preload.start(...inject(SocialApi).feedCall({ group })));
  }
  return calls;
});

export const preloadInbox = preloadAll((preload) => [
  preload.start(...inject(SocialApi).inboxCall('all')),
]);

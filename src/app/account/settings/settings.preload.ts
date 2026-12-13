import { inject } from '@angular/core';
import { listPasskeys } from '../../core/api/fn/me/list-passkeys';
import { mySessions } from '../../core/api/fn/me/my-sessions';
import { preloadAll } from '../../core/preload';
import { SocialApi } from '../../social/data/social-api';

/**
 * A settings section opens filled in: Account (also the first section without a slug) with its
 * passkeys and sessions, Meldingen with its matrix. The rest read what's already loaded.
 */
export const preloadSettings = preloadAll((preload, route) => {
  switch (route.paramMap.get('section') ?? 'account') {
    case 'account':
      return [preload.start(listPasskeys, {}), preload.start(mySessions, {})];
    case 'meldingen':
      return [preload.start(...inject(SocialApi).notificationsCall())];
    default:
      return [];
  }
});

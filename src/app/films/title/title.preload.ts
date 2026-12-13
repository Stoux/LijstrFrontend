import { inject } from '@angular/core';
import { getTitle } from '../../core/api/fn/titles/get-title';
import { CurrentGroup } from '../../core/auth/current-group';
import { apiContext } from '../../core/http/api-context';
import { preload } from '../../core/preload';

/** The title page's own call, shared by its route and its resource. */
export const titleContext = () => apiContext({ inline: ['not_found'] });

export const preloadTitle = preload(
  getTitle,
  (route) => {
    const group = inject(CurrentGroup);
    // a public group's slug is only known once its host has loaded; that page loads as before
    if (group.isPublic) return null;
    return { id: Number(route.paramMap.get('id')), group: group.slug() ?? undefined };
  },
  titleContext,
);

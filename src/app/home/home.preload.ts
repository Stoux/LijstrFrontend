import { inject } from '@angular/core';
import { getDashboardFilms } from '../core/api/fn/films/get-dashboard-films';
import { getUpNext } from '../core/api/fn/series/get-up-next';
import { Auth } from '../core/auth/auth';
import { CurrentGroup } from '../core/auth/current-group';
import { preloadAll } from '../core/preload';
import { homeAgendaQuery } from '../series/calendar/home-agenda';
import { SeriesApi } from '../series/data/series-api';
import { SocialApi } from '../social/data/social-api';
import { homeReviewsQuery } from '../social/home/home-reviews';

/** Home opens complete: Te doen, Up next, the agenda, Recente reviews and the feed. */
export const preloadHome = preloadAll((preload) => {
  const auth = inject(Auth);
  const group = inject(CurrentGroup).slug();
  const social = inject(SocialApi);
  const series = inject(SeriesApi);
  const calls: Promise<unknown>[] = [
    preload.start(getDashboardFilms, {}),
    preload.start(...series.calendarCall(homeAgendaQuery())),
  ];
  if (auth.can('shows')) calls.push(preload.start(getUpNext, {}));
  if (group) {
    calls.push(preload.start(...social.feedCall({ group })));
    calls.push(preload.start(...social.feedCall(homeReviewsQuery(group))));
  }
  return calls;
});

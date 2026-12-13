import type { Routes } from '@angular/router';
import { preloadCalendar } from './calendar/calendar.preload';
import { seriesScope } from './series-scope';

export default [
  {
    path: '',
    title: 'nav.calendar',
    providers: [seriesScope],
    resolve: { ready: preloadCalendar },
    loadComponent: () => import('./calendar/calendar-page').then((m) => m.CalendarPage),
  },
] satisfies Routes;

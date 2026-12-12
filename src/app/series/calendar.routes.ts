import type { Routes } from '@angular/router';
import { seriesScope } from './series-scope';

export default [
  {
    path: '',
    title: 'nav.calendar',
    providers: [seriesScope],
    loadComponent: () => import('./calendar/calendar-page').then((m) => m.CalendarPage),
  },
] satisfies Routes;

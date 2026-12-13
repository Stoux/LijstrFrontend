import { inject } from '@angular/core';
import { preloadAll } from '../../core/preload';
import { SeriesApi } from '../data/series-api';
import type { CalendarLayer } from '../data/series-models';
import { addDays, dayKey } from './calendar-days';

/** The page always asks for every layer; the chips filter in place. */
export const CALENDAR_LAYERS: CalendarLayer[] = ['watching', 'wish', 'returning', 'reviewers'];
/** Days after today in the list. */
export const CALENDAR_AHEAD = 45;
/** Days before today the list opens with. */
export const CALENDAR_BACK = 30;

export function calendarQuery(range: { from: string; to: string }, specials: boolean) {
  return { ...range, specials, layers: CALENDAR_LAYERS };
}

/** The kalender opens on its list: from a month back to [CALENDAR_AHEAD] days ahead. */
export const preloadCalendar = preloadAll((preload) => {
  const series = inject(SeriesApi);
  const today = dayKey(new Date());
  const range = { from: addDays(today, -CALENDAR_BACK), to: addDays(today, CALENDAR_AHEAD) };
  return [preload.start(...series.calendarCall(calendarQuery(range, false)))];
});

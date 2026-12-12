/** Days for the calendar: everything in Europe/Amsterdam, keyed "2026-12-12". */
import type { CalendarItem } from '../data/series-models';

const KEY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Amsterdam',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const DAY_MS = 86_400_000;

/** The Amsterdam day of an instant. */
export function dayKey(date: Date): string {
  return KEY.format(date);
}

/** The day an item falls on (the backend gives the Dutch air date). */
export function itemDay(item: Pick<CalendarItem, 'date'>): string {
  return item.date;
}

/** Within a day: timed items in time order, date-only ones first. */
function sortKey(item: Pick<CalendarItem, 'date' | 'at'>): string {
  return item.at ?? item.date;
}

/** "2026-12-12" plus n days. */
export function addDays(key: string, n: number): string {
  const d = new Date(`${key}T12:00:00Z`);
  return new Date(d.getTime() + n * DAY_MS).toISOString().slice(0, 10);
}

export interface DayGroup {
  key: string;
  today: boolean;
  past: boolean;
  items: CalendarItem[];
}

/** Items per day, oldest first; today always has a group, also when nothing airs. */
export function groupByDay(items: readonly CalendarItem[], today: string): DayGroup[] {
  const groups = new Map<string, DayGroup>();
  const group = (key: string) => {
    let g = groups.get(key);
    if (!g) {
      g = { key, today: key === today, past: key < today, items: [] };
      groups.set(key, g);
    }
    return g;
  };
  group(today);
  for (const item of items) {
    group(itemDay(item)).items.push(item);
  }
  for (const g of groups.values()) {
    g.items.sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  }
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export interface MonthCell {
  key: string;
  day: number;
  inMonth: boolean;
}

/** Six weeks from the Monday on or before the 1st of `month` (0-11). */
export function monthGrid(year: number, month: number): MonthCell[] {
  const first = new Date(Date.UTC(year, month, 1, 12));
  const offset = (first.getUTCDay() + 6) % 7;
  const start = first.getTime() - offset * DAY_MS;
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start + i * DAY_MS);
    return {
      key: d.toISOString().slice(0, 10),
      day: d.getUTCDate(),
      inMonth: d.getUTCMonth() === ((month % 12) + 12) % 12,
    };
  });
}

/** Year and month `offset` months from the month of `today`. */
export function shiftMonth(today: string, offset: number): { year: number; month: number } {
  const total = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + offset;
  return { year: Math.floor(total / 12), month: total % 12 };
}

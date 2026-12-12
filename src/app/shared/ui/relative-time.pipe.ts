import { Pipe, type PipeTransform } from '@angular/core';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const UNITS: Record<string, [string, string, string, string, string, string]> = {
  // now, minutes, hours, days, weeks, months; years come after the number too
  nl: ['nu', 'm', 'u', 'd', 'w', 'mnd'],
  en: ['now', 'm', 'h', 'd', 'w', 'mo'],
};
const YEARS: Record<string, string> = { nl: 'j', en: 'y' };

/** The compact age of a moment: "nu", "12m", "3u", "5d", "4w", "8mnd", "2j". */
export function relativeTime(value: string, lang: string, now = Date.now()): string {
  const [justNow, m, h, d, w, mo] = UNITS[lang] ?? UNITS['nl'];
  const age = Math.max(0, now - Date.parse(value));
  if (age < MINUTE) return justNow;
  if (age < HOUR) return `${Math.floor(age / MINUTE)}${m}`;
  if (age < DAY) return `${Math.floor(age / HOUR)}${h}`;
  if (age < 7 * DAY) return `${Math.floor(age / DAY)}${d}`;
  if (age < 31 * DAY) return `${Math.floor(age / (7 * DAY))}${w}`;
  if (age < 365 * DAY) return `${Math.floor(age / (30.44 * DAY))}${mo}`;
  return `${Math.floor(age / (365.25 * DAY))}${YEARS[lang] ?? YEARS['nl']}`;
}

/** Pass the active language so it re-renders on a switch. */
@Pipe({ name: 'relativeTime' })
export class RelativeTimePipe implements PipeTransform {
  transform(value: string | null | undefined, lang: string): string {
    return value ? relativeTime(value, lang) : '';
  }
}

import { Pipe, type PipeTransform } from '@angular/core';

const formats = new Map<string, Intl.DateTimeFormat>();

/** "3 dec" (this year) or "3 dec 2025". Pass the active language so it re-renders on switch. */
@Pipe({ name: 'shortDate' })
export class ShortDatePipe implements PipeTransform {
  transform(value: string | null | undefined, lang: string): string {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    const withYear = date.getFullYear() !== new Date().getFullYear();
    const key = `${lang}|${withYear}`;
    let format = formats.get(key);
    if (!format) {
      format = new Intl.DateTimeFormat(lang, {
        day: 'numeric',
        month: 'short',
        ...(withYear ? { year: 'numeric' } : {}),
        timeZone: 'Europe/Amsterdam',
      });
      formats.set(key, format);
    }
    return format.format(date).replace('.', '');
  }
}

const ZONE = 'Europe/Amsterdam';

/**
 * A watch's date as precise as it was logged: "za 14 nov" (exact / day), "nov 2026" (month),
 * "2026" (year), nothing for an undated one.
 */
export function watchDate(at: string, precision: string, lang: string): string | null {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  switch (precision) {
    case 'exact':
    case 'day':
      return d.toLocaleDateString(lang, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: ZONE,
      });
    case 'month':
      return d.toLocaleDateString(lang, { month: 'short', year: 'numeric', timeZone: ZONE });
    case 'year':
      return d.toLocaleDateString(lang, { year: 'numeric', timeZone: ZONE });
    default:
      return null;
  }
}

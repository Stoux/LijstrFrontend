import { featureScope } from '../core/i18n/i18n';

/** Series translations, shared by the series pages and the calendar. */
export const seriesScope = featureScope('series', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

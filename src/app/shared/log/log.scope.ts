import { featureScope } from '../../core/i18n/i18n';

/** Texts of the shared log flow; add to the providers of every route that shows `LogPage`. */
export const logScope = featureScope('log', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

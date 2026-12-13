import { featureScope } from '../core/i18n/i18n';

/** Filmavond and Samen kijken translations, shared by their pages and the home block. */
export const movienightScope = featureScope('movienight', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

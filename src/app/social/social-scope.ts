import { featureScope } from '../core/i18n/i18n';

export const socialScope = featureScope('social', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

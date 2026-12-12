import { featureScope } from '../core/i18n/i18n';

/** Integration texts: the connection pages, the suggestions card and the server badge. */
export const integrationsScope = featureScope('integrations', {
  nl: () => import('./i18n/nl.json'),
  en: () => import('./i18n/en.json'),
});

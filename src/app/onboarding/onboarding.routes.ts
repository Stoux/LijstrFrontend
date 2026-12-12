import type { Routes } from '@angular/router';
import { featureScope } from '../core/i18n/i18n';
import { seriesScope } from '../series/series-scope';
import { OnboardingPage } from './onboarding-page';

/** `/welkom`, full page without the app shell. */
export default [
  {
    path: '',
    providers: [
      featureScope('onboarding', {
        nl: () => import('./i18n/nl.json'),
        en: () => import('./i18n/en.json'),
      }),
      // the series entry flow reused in the Series step
      seriesScope,
    ],
    children: [{ path: '', title: 'nav.welcome', component: OnboardingPage }],
  },
] satisfies Routes;

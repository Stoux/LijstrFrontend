import { TranslocoTestingModule } from '@jsverse/transloco';
import nl from '../app/core/i18n/nl.json';

/** Root Dutch strings, preloaded, so specs can assert on real UI text. */
export function translocoTesting() {
  return TranslocoTestingModule.forRoot({
    langs: { nl },
    translocoConfig: { availableLangs: ['nl'], defaultLang: 'nl' },
    preloadLangs: true,
  });
}

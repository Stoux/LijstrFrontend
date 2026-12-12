import {
  type EnvironmentProviders,
  Injectable,
  inject,
  isDevMode,
  makeEnvironmentProviders,
  provideAppInitializer,
  signal,
} from '@angular/core';
import {
  type Translation,
  type TranslocoLoader,
  TranslocoService,
  provideTransloco,
  provideTranslocoScope,
} from '@jsverse/transloco';
import { readPref, writePref } from '../prefs';

export const LANGS = ['nl', 'en'] as const;
export type Lang = (typeof LANGS)[number];

type JsonModule = Promise<{ default: Translation }>;
export type ScopeFiles = Record<Lang, () => JsonModule>;

const rootFiles: ScopeFiles = {
  nl: () => import('./nl.json'),
  en: () => import('./en.json'),
};

function isLang(value: string | null): value is Lang {
  return (LANGS as readonly (string | null)[]).includes(value);
}

export function storedLang(): Lang {
  const value = readPref('lang');
  return isLang(value) ? value : 'nl';
}

@Injectable({ providedIn: 'root' })
export class RootTranslationLoader implements TranslocoLoader {
  getTranslation(lang: string): Promise<Translation> {
    return rootFiles[isLang(lang) ? lang : 'nl']().then((m) => m.default);
  }
}

@Injectable({ providedIn: 'root' })
export class Language {
  private readonly transloco = inject(TranslocoService);
  private readonly _current = signal<Lang>(storedLang());
  readonly current = this._current.asReadonly();

  set(lang: Lang): void {
    this._current.set(lang);
    this.transloco.setActiveLang(lang);
    document.documentElement.lang = lang;
    writePref('lang', lang);
  }
}

export function provideI18n(): EnvironmentProviders {
  const lang = storedLang();
  return makeEnvironmentProviders([
    provideTransloco({
      config: {
        availableLangs: [...LANGS],
        defaultLang: lang,
        fallbackLang: 'nl',
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
        missingHandler: { useFallbackTranslation: true, logMissingKey: isDevMode() },
      },
      loader: RootTranslationLoader,
    }),
    provideAppInitializer(() => {
      document.documentElement.lang = lang;
      // root strings are needed by the shell and the error toasts, load them before first render
      return inject(TranslocoService).load(lang);
    }),
  ]);
}

/** Per-feature translations, bundled with the feature's lazy chunk. Keys live under `<scope>.`. */
export function featureScope(scope: string, files: ScopeFiles) {
  return provideTranslocoScope({ scope, loader: files });
}

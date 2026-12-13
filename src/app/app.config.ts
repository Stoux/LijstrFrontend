import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  type ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withNavigationErrorHandler,
} from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import { routes } from './app.routes';
import { provideApiConfiguration } from './core/api/api-configuration';
import { Auth } from './core/auth/auth';
import { navigationFailed, provideErrorReporting } from './core/errors/error-reporting';
import { errorInterceptor } from './core/http/error.interceptor';
import { I18nTitleStrategy } from './core/i18n/i18n-title-strategy';
import { provideI18n } from './core/i18n/i18n';
import { ScrollOnNavigate } from './core/router-scroll';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideErrorReporting(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withNavigationErrorHandler(navigationFailed),
    ),
    { provide: TitleStrategy, useClass: I18nTitleStrategy },
    provideHttpClient(withFetch(), withInterceptors([errorInterceptor])),
    // same origin: the dev server and nginx both proxy /api
    provideApiConfiguration(''),
    provideI18n(),
    provideSpartanHlm(),
    // routes depend on who's logged in; an API that's down means "anonymous" (and a toast)
    provideAppInitializer(() =>
      inject(Auth)
        .load()
        .catch(() => undefined),
    ),
    provideAppInitializer(() => void inject(ScrollOnNavigate)),
    // caching plus web push (push-sw.js wraps ngsw-worker.js); off on the dev server
    provideServiceWorker('push-sw.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};

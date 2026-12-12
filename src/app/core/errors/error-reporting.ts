import { HttpErrorResponse } from '@angular/common/http';
import {
  ErrorHandler,
  type EnvironmentProviders,
  Injectable,
  inject,
  makeEnvironmentProviders,
} from '@angular/core';
import { type NavigationError, RedirectCommand, Router } from '@angular/router';
import { SessionAbandoned } from '../auth/session-recovery';

type SentryModule = typeof import('@sentry/angular');

const dsn = LIJSTR_SENTRY_DSN_WEB;
let sentry: Promise<SentryModule> | null = null;

/**
 * Call before bootstrap. Without a DSN (local dev, CI) Sentry stays off and is never downloaded;
 * with one it loads beside the app, errors raised before that are sent once it's there.
 */
export function initSentry(): void {
  if (!dsn || sentry) {
    return;
  }
  sentry = import('@sentry/angular').then((module) => {
    module.init({ dsn, release: `lijstr-web@${LIJSTR_WEB_VERSION}` });
    return module;
  });
}

@Injectable({ providedIn: 'root' })
export class ErrorReporter {
  /** Returns a short reference to show the user; it's on the Sentry event as tag `ref`. */
  report(error: unknown, extra?: Record<string, unknown>): string {
    const ref = `err_${Math.random().toString(36).slice(2, 8)}`;
    void sentry?.then((module) => module.captureException(error, { extra, tags: { ref } }));
    return ref;
  }
}

/**
 * Failed API calls were already toasted and reported by the HTTP interceptor, and a logged-out
 * session is the user's choice; when a caller doesn't catch them they end up here once more.
 */
function alreadyHandled(error: unknown): boolean {
  return error instanceof HttpErrorResponse || error instanceof SessionAbandoned;
}

@Injectable()
export class ReportingErrorHandler extends ErrorHandler {
  private readonly reporter = inject(ErrorReporter);

  override handleError(error: unknown): void {
    if (alreadyHandled(error)) {
      return;
    }
    super.handleError(error);
    this.reporter.report(error);
  }
}

export const ERROR_PATH = '/fout';

/** A lazy chunk that's gone: a deploy replaced the build under an open tab. */
function isChunkError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|Importing a module script failed|Loading chunk/i.test(
    message,
  );
}

/**
 * Router navigation errors (run in an injection context): API failures were handled by the
 * interceptor already; anything else shows the error page in place, with a reference.
 */
export function navigationFailed(event: NavigationError): RedirectCommand | void {
  const error: unknown = event.error;
  if (alreadyHandled(error)) {
    return;
  }
  const ref = inject(ErrorReporter).report(error);
  const soort = isChunkError(error) ? 'chunk' : 'fout';
  // the address bar shows where you were going, so "try again" (a reload) opens that page
  return new RedirectCommand(
    inject(Router).createUrlTree([ERROR_PATH], { queryParams: { soort, ref } }),
    { browserUrl: event.url },
  );
}

export function provideErrorReporting(): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: ErrorHandler, useClass: ReportingErrorHandler }]);
}

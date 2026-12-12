import { HttpErrorResponse } from '@angular/common/http';
import {
  ErrorHandler,
  type EnvironmentProviders,
  Injectable,
  inject,
  makeEnvironmentProviders,
} from '@angular/core';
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
  report(error: unknown, extra?: Record<string, unknown>): void {
    void sentry?.then((module) => module.captureException(error, { extra }));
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

export function provideErrorReporting(): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: ErrorHandler, useClass: ReportingErrorHandler }]);
}

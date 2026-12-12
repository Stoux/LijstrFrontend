import {
  HttpErrorResponse,
  type HttpInterceptorFn,
  type HttpRequest,
  HttpXsrfTokenExtractor,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { Auth } from '../auth/auth';
import { FORBIDDEN_PATH } from '../auth/guards';
import { SessionRecovery } from '../auth/session-recovery';
import { ErrorReporter } from '../errors/error-reporting';
import { Notifier } from '../notify/notifier';
import { INLINE_ERRORS, NO_SESSION_RECOVERY, QUIET } from './api-context';
import { errorCodeOf, problemOf } from './problem';

const XSRF_HEADER = 'X-XSRF-TOKEN';

/**
 * One place for API failures (see the M0 contract):
 * - 401 while logged in → re-login dialog in place, then the call is retried;
 *   401 while anonymous → login page, back here afterwards
 * - codes the caller handles inline, and `validation_failed` → left to the caller
 * - 403 → no-access page in place
 * - everything else → toast + Sentry
 * The error is always rethrown so callers can still react.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const notifier = inject(Notifier);
  const reporter = inject(ErrorReporter);
  const transloco = inject(TranslocoService);
  const auth = inject(Auth);
  const recovery = inject(SessionRecovery);
  const xsrf = inject(HttpXsrfTokenExtractor);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || !req.url.startsWith('/api/')) {
        return throwError(() => error);
      }

      const code = errorCodeOf(error);
      if (error.status === 401 && !req.context.get(NO_SESSION_RECOVERY)) {
        if (auth.loggedIn()) {
          return from(recovery.waitForRelogin()).pipe(
            switchMap(() => next(withFreshXsrf(req, xsrf.getToken()))),
          );
        }
        void router.navigate(['/login'], { queryParams: { terug: router.url } });
        return throwError(() => error);
      }
      if (
        error.status === 401 ||
        // "Not Modified" on a conditional request is an answer, not a failure
        error.status === 304 ||
        req.context.get(QUIET) ||
        code === 'validation_failed' ||
        (req.context.get(INLINE_ERRORS) as readonly string[]).includes(code)
      ) {
        return throwError(() => error);
      }

      if (error.status === 403) {
        void router.navigateByUrl(FORBIDDEN_PATH, { skipLocationChange: true });
      } else {
        const key = `errors.${code}`;
        const message = transloco.translate<string>(key);
        notifier.error(
          message === key ? transloco.translate<string>('errors.internal_error') : message,
        );
        if (code !== 'network') {
          reporter.report(error, { problem: problemOf(error), url: req.url });
        }
      }
      return throwError(() => error);
    }),
  );
};

/** Logging in again rotates the CSRF cookie; the retried call needs the new token. */
function withFreshXsrf(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  if (!token || req.method === 'GET' || req.method === 'HEAD') {
    return req;
  }
  return req.clone({ setHeaders: { [XSRF_HEADER]: token } });
}

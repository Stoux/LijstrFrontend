import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { catchError, throwError } from 'rxjs';
import { ErrorReporter } from '../errors/error-reporting';
import { Notifier } from '../notify/notifier';
import { errorCodeOf, problemOf } from './problem';

export const SESSION_EXPIRED_PATH = '/sessie-verlopen';
export const FORBIDDEN_PATH = '/geen-toegang';

/**
 * One place for API failures (see the M0 contract): 401 → session expired, 403 → no-access page,
 * validation errors → left to the form, everything else → toast + Sentry. The error is always
 * rethrown so callers can still react.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const notifier = inject(Notifier);
  const reporter = inject(ErrorReporter);
  const transloco = inject(TranslocoService);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || !req.url.startsWith('/api/')) {
        return throwError(() => error);
      }

      const code = errorCodeOf(error);
      if (error.status === 401) {
        // M1 replaces this with the re-login flow that keeps unsaved input
        if (!router.url.startsWith(SESSION_EXPIRED_PATH)) {
          void router.navigateByUrl(SESSION_EXPIRED_PATH);
        }
      } else if (error.status === 403) {
        void router.navigateByUrl(FORBIDDEN_PATH, { skipLocationChange: true });
      } else if (code !== 'validation_failed') {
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

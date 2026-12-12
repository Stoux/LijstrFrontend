import { HttpContext, HttpContextToken } from '@angular/common/http';
import type { ErrorCode } from '../api/models';

/** errorCodes the caller shows inline (next to a form, in place of a page), so no toast. */
export const INLINE_ERRORS = new HttpContextToken<readonly ErrorCode[]>(() => []);

/** A 401 on this call means "not logged in", not "session expired": no re-login dialog. */
export const NO_SESSION_RECOVERY = new HttpContextToken<boolean>(() => false);

export function apiContext(options: {
  inline?: readonly ErrorCode[];
  noRecovery?: boolean;
}): HttpContext {
  const context = new HttpContext();
  if (options.inline) {
    context.set(INLINE_ERRORS, options.inline);
  }
  if (options.noRecovery) {
    context.set(NO_SESSION_RECOVERY, true);
  }
  return context;
}

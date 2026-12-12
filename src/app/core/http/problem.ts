import { HttpErrorResponse } from '@angular/common/http';
import type { ErrorCode, FieldError, ProblemDetail } from '../api/models';

/** errorCode values the frontend adds for failures that never reached the API. */
export type ClientErrorCode = 'network';

export function problemOf(error: unknown): ProblemDetail | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (body && typeof body === 'object' && typeof (body as ProblemDetail).errorCode === 'string') {
    return body as ProblemDetail;
  }
  return null;
}

export function errorCodeOf(error: HttpErrorResponse): ErrorCode | ClientErrorCode {
  if (error.status === 0) {
    return 'network';
  }
  return problemOf(error)?.errorCode ?? 'internal_error';
}

/**
 * Field errors of a `validation_failed` response, keyed by field name. Forms show them next to
 * the field: translate `validation.<code>`, fall back to the English `message`.
 */
export function fieldErrorsOf(error: unknown): Record<string, FieldError[]> | null {
  const problem = problemOf(error);
  if (problem?.errorCode !== 'validation_failed') {
    return null;
  }
  const byField: Record<string, FieldError[]> = {};
  for (const fieldError of problem.fieldErrors ?? []) {
    (byField[fieldError.field] ??= []).push(fieldError);
  }
  return byField;
}

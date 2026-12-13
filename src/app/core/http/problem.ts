import { HttpErrorResponse } from '@angular/common/http';
import type { FieldTree, TreeValidationResult } from '@angular/forms/signals';
import type { ApiFieldError, ErrorCode, ProblemDetail } from '../api/models';

/** errorCode values the frontend adds for failures that never reached the API. */
export type ClientErrorCode = 'network';

export function problemOf(error: unknown): ProblemDetail | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  let body: unknown = error.error;
  // calls generated with `responseType: 'text'` (the 204 ones) get the problem as a string
  if (typeof body === 'string' && body.startsWith('{')) {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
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
export function fieldErrorsOf(error: unknown): Record<string, ApiFieldError[]> | null {
  const problem = problemOf(error);
  if (problem?.errorCode !== 'validation_failed') {
    return null;
  }
  const byField: Record<string, ApiFieldError[]> = {};
  for (const fieldError of problem.fieldErrors ?? []) {
    (byField[fieldError.field] ??= []).push(fieldError);
  }
  return byField;
}

/**
 * Turns a failed submit into Signal Forms errors: `fieldErrors` land on their field, a code from
 * `byCode` on that field, any other code on the form itself (`kind` = the errorCode). Failures
 * without a ProblemDetail were already toasted by the interceptor, so they add nothing.
 */
export function submitErrors<T>(
  error: unknown,
  root: FieldTree<T>,
  byCode: Partial<Record<ErrorCode, FieldTree<unknown>>> = {},
): TreeValidationResult {
  if (!(error instanceof HttpErrorResponse)) {
    throw error;
  }
  const problem = problemOf(error);
  if (!problem) {
    return [];
  }
  if (problem.errorCode === 'validation_failed') {
    const fields = root as unknown as Record<string, FieldTree<unknown> | undefined>;
    return (problem.fieldErrors ?? []).map((fieldError) => ({
      kind: fieldError.code,
      message: fieldError.message,
      fieldTree: fields[fieldError.field] ?? root,
    }));
  }
  return [{ kind: problem.errorCode, fieldTree: byCode[problem.errorCode] ?? root }];
}

import { HttpErrorResponse } from '@angular/common/http';
import { errorCodeOf, fieldErrorsOf, problemOf } from './problem';

const response = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

describe('problem helpers', () => {
  it('reads a ProblemDetail body', () => {
    const body = { type: 't', title: 'Not found', status: 404, errorCode: 'not_found' };

    expect(problemOf(response(404, body))).toEqual(body);
    expect(errorCodeOf(response(404, body))).toBe('not_found');
  });

  it('ignores bodies without an errorCode', () => {
    expect(problemOf(response(502, '<html></html>'))).toBeNull();
    expect(problemOf(new Error('boom'))).toBeNull();
    expect(errorCodeOf(response(502, null))).toBe('internal_error');
    expect(errorCodeOf(response(0, null))).toBe('network');
  });

  it('groups field errors by field for validation_failed only', () => {
    const fieldErrors = [
      { field: 'username', code: 'too_short', message: 'Too short' },
      { field: 'username', code: 'taken', message: 'Taken' },
      { field: 'email', code: 'invalid', message: 'Invalid' },
    ];
    const validation = response(400, { status: 400, errorCode: 'validation_failed', fieldErrors });

    expect(fieldErrorsOf(validation)).toEqual({
      username: [fieldErrors[0], fieldErrors[1]],
      email: [fieldErrors[2]],
    });
    expect(fieldErrorsOf(response(404, { status: 404, errorCode: 'not_found' }))).toBeNull();
  });
});

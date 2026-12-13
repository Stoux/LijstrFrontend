import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { errorCodeOf, fieldErrorsOf, problemOf, submitErrors } from './problem';

const response = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

describe('problem helpers', () => {
  it('reads a ProblemDetail body', () => {
    const body = { type: 't', title: 'Not found', status: 404, errorCode: 'not_found' };

    expect(problemOf(response(404, body))).toEqual(body);
    expect(errorCodeOf(response(404, body))).toBe('not_found');
  });

  it('reads a ProblemDetail that came as text (calls with responseType text)', () => {
    const body = { status: 409, errorCode: 'conflict', reason: 'group_not_empty' };

    expect(problemOf(response(409, JSON.stringify(body)))).toEqual(body);
    expect(errorCodeOf(response(409, JSON.stringify(body)))).toBe('conflict');
    expect(problemOf(response(500, '{not json'))).toBeNull();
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

  describe('submitErrors', () => {
    const makeForm = () =>
      TestBed.runInInjectionContext(() => form(signal({ username: '', email: '' })));

    it('puts field errors on their field', () => {
      const f = makeForm();
      const errors = submitErrors(
        response(400, {
          errorCode: 'validation_failed',
          fieldErrors: [{ field: 'username', code: 'too_short', message: 'Too short' }],
        }),
        f,
      );

      expect(errors).toEqual([{ kind: 'too_short', message: 'Too short', fieldTree: f.username }]);
    });

    it('puts a mapped code on its field and any other code on the form', () => {
      const f = makeForm();

      expect(
        submitErrors(response(409, { errorCode: 'email_taken' }), f, { email_taken: f.email }),
      ).toEqual([{ kind: 'email_taken', fieldTree: f.email }]);
      expect(submitErrors(response(401, { errorCode: 'invalid_credentials' }), f)).toEqual([
        { kind: 'invalid_credentials', fieldTree: f },
      ]);
    });

    it('adds nothing for failures the interceptor already toasted, and rethrows bugs', () => {
      const f = makeForm();

      expect(submitErrors(response(502, '<html></html>'), f)).toEqual([]);
      expect(() => submitErrors(new TypeError('bug'), f)).toThrow(TypeError);
    });
  });
});

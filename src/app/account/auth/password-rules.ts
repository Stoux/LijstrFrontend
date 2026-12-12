import { type SchemaPath, required, validate } from '@angular/forms/signals';

/** Same rule as the backend (min 8 characters, nothing else), same code: `weak_password`. */
export const MIN_PASSWORD_LENGTH = 8;

export function newPassword(path: SchemaPath<string>): void {
  required(path);
  validate(path, ({ value }) =>
    value().length > 0 && value().length < MIN_PASSWORD_LENGTH
      ? { kind: 'weak_password' }
      : undefined,
  );
}

/** Four segments, one per 3 characters, as in the prototype. Purely a hint. */
export function strengthSegments(password: string): boolean[] {
  return [1, 2, 3, 4].map((i) => password.length >= i * 3);
}

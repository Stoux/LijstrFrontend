import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { FieldState, ValidationError } from '@angular/forms/signals';
import { TranslocoService } from '@jsverse/transloco';

function translated(transloco: TranslocoService, prefix: string, error: ValidationError): string {
  const key = `${prefix}.${error.kind}`;
  const text = transloco.translate<string>(key);
  return text === key
    ? (error.message ?? transloco.translate<string>('errors.internal_error'))
    : text;
}

/** Errors of one field, once it was touched or submitted: `validation.<kind>`. */
@Component({
  selector: 'app-field-errors',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (message of messages(); track message) {
      <span class="text-bad mt-1 block text-xs" role="alert">{{ message }}</span>
    }
  `,
})
export class FieldErrors {
  private readonly transloco = inject(TranslocoService);
  readonly state = input.required<FieldState<unknown>>();

  protected readonly messages = computed(() => {
    const state = this.state();
    if (!state.touched()) {
      return [];
    }
    return state.errors().map((error) => translated(this.transloco, 'validation', error));
  });
}

/** Form-level errors from the server (`kind` = errorCode): `errors.<code>` in a box. */
@Component({
  selector: 'app-form-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (message of messages(); track message) {
      <div class="card text-bad p-3 text-sm" role="alert" data-testid="form-error">
        {{ message }}
      </div>
    }
  `,
})
export class FormError {
  private readonly transloco = inject(TranslocoService);
  readonly state = input.required<FieldState<unknown>>();

  /** `errors()` of the root holds only errors placed on the form itself. */
  protected readonly messages = computed(() =>
    this.state()
      .errors()
      .map((error) => translated(this.transloco, 'errors', error)),
  );
}

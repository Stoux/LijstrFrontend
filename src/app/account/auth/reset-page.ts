import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormRoot, form, required, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { confirmPasswordReset } from '../../core/api/fn/auth/confirm-password-reset';
import { Auth } from '../../core/auth/auth';
import { apiContext } from '../../core/http/api-context';
import { submitErrors } from '../../core/http/problem';
import { FieldErrors, FormError } from '../../shared/ui/form-errors';
import { PasswordInput } from '../../shared/ui/password-input';
import { newPassword, strengthSegments } from './password-rules';

@Component({
  selector: 'app-reset-page',
  imports: [
    FormRoot,
    RouterLink,
    TranslocoDirective,
    HlmButtonImports,
    FieldErrors,
    FormError,
    PasswordInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form *transloco="let t; prefix: 'account.reset'" [formRoot]="f" class="mt-8 space-y-4">
      <h1 class="h-display text-3xl">{{ t('title') }}</h1>
      <app-form-error [state]="f()" />
      @if (tokenInvalid()) {
        <a routerLink="/wachtwoord-vergeten" class="link block text-sm">{{ t('newLink') }}</a>
      }
      <label class="block">
        <span class="label">{{ t('password') }}</span>
        <app-password-input [field]="f.password" autocomplete="new-password" />
        <app-field-errors [state]="f.password()" />
      </label>
      <div class="flex gap-1" aria-hidden="true">
        @for (on of strength(); track $index) {
          <div class="h-1 flex-1 rounded-full" [class]="on ? 'bg-primary' : 'bg-secondary'"></div>
        }
      </div>
      <label class="block">
        <span class="label">{{ t('repeat') }}</span>
        <app-password-input [field]="f.repeat" autocomplete="new-password" />
        <app-field-errors [state]="f.repeat()" />
      </label>
      <button hlmBtn size="lg" class="w-full" type="submit" [disabled]="f().submitting()">
        {{ t('submit') }}
      </button>
    </form>
  `,
})
export class ResetPage {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  readonly token = input.required<string>();

  private readonly model = signal({ password: '', repeat: '' });
  protected readonly strength = computed(() => strengthSegments(this.model().password));
  protected readonly tokenInvalid = computed(() =>
    this.f()
      .errors()
      .some((error) => error.kind === 'token_invalid'),
  );

  protected readonly f = form(
    this.model,
    (p) => {
      newPassword(p.password);
      required(p.repeat);
      validate(p.repeat, ({ value, valueOf }) =>
        value() && value() !== valueOf(p.password) ? { kind: 'mismatch' } : undefined,
      );
    },
    {
      submission: {
        action: async (field) => {
          try {
            const me = await this.api.invoke(
              confirmPasswordReset,
              { body: { token: this.token(), newPassword: this.model().password } },
              apiContext({ inline: ['token_invalid', 'weak_password'], noRecovery: true }),
            );
            this.auth.set(me);
            await this.router.navigateByUrl('/');
            return undefined;
          } catch (error) {
            return submitErrors(error, field, { weak_password: field.password });
          }
        },
      },
    },
  );
}

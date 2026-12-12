import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, email, form, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { requestPasswordReset } from '../../core/api/fn/auth/request-password-reset';
import { apiContext } from '../../core/http/api-context';
import { submitErrors } from '../../core/http/problem';
import { FieldErrors, FormError } from '../../shared/ui/form-errors';

@Component({
  selector: 'app-forgot-page',
  imports: [
    FormRoot,
    FormField,
    RouterLink,
    TranslocoDirective,
    HlmButtonImports,
    FieldErrors,
    FormError,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t; prefix: 'account.forgot'">
      @if (sent()) {
        <div class="mt-8 space-y-3">
          <div class="text-4xl" aria-hidden="true">📬</div>
          <h1 class="h-display text-3xl">{{ t('sentTitle') }}</h1>
          <p class="text-muted-foreground text-sm">{{ t('sentText') }}</p>
          <a hlmBtn variant="secondary" class="w-full" routerLink="/login">{{ t('toLogin') }}</a>
        </div>
      } @else {
        <form [formRoot]="f" class="mt-8 space-y-4">
          <h1 class="h-display text-3xl">{{ t('title') }}</h1>
          <p class="text-muted-foreground text-sm">{{ t('text') }}</p>
          <app-form-error [state]="f()" />
          <label class="block">
            <span class="label">{{ t('email') }}</span>
            <input
              class="input mt-1"
              type="email"
              autocomplete="email"
              [formField]="f.email"
              [placeholder]="t('emailPlaceholder')"
            />
            <app-field-errors [state]="f.email()" />
          </label>
          <button hlmBtn size="lg" class="w-full" type="submit" [disabled]="f().submitting()">
            {{ t('submit') }}
          </button>
          <a routerLink="/login" class="text-muted-foreground block text-center text-sm">
            {{ t('back') }}
          </a>
        </form>
      }
    </ng-container>
  `,
})
export class ForgotPage {
  private readonly api = inject(Api);
  protected readonly sent = signal(false);
  private readonly model = signal({ email: '' });

  protected readonly f = form(
    this.model,
    (p) => {
      required(p.email);
      email(p.email);
    },
    {
      submission: {
        action: async (field) => {
          try {
            await this.api.invoke(
              requestPasswordReset,
              { body: this.model() },
              apiContext({ inline: ['rate_limited'], noRecovery: true }),
            );
            this.sent.set(true);
            return undefined;
          } catch (error) {
            return submitErrors(error, field);
          }
        },
      },
    },
  );
}

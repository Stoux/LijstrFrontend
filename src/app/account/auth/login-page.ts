import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormField, FormRoot, form, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLock } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Auth } from '../../core/auth/auth';
import { safeReturnUrl } from '../../core/auth/guards';
import { submitErrors } from '../../core/http/problem';
import { FieldErrors, FormError } from '../../shared/ui/form-errors';
import { PasswordInput } from '../../shared/ui/password-input';
import { PasskeyLogin } from './passkey-login';

@Component({
  selector: 'app-login-page',
  imports: [
    FormRoot,
    FormField,
    RouterLink,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    FieldErrors,
    FormError,
    PasswordInput,
  ],
  providers: [PasskeyLogin, provideIcons({ lucideLock })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form *transloco="let t; prefix: 'account'" [formRoot]="f" class="mt-8 space-y-4">
      <h1 class="h-display text-3xl">{{ t('login.title') }}</h1>
      <app-form-error [state]="f()" />
      @if (passkey.failed()) {
        <div class="card text-bad p-3 text-sm" role="alert">{{ t('login.passkeyFailed') }}</div>
      }
      <label class="block">
        <span class="label">{{ t('login.login') }}</span>
        <input class="input mt-1" [formField]="f.login" autocomplete="username webauthn" />
        <app-field-errors [state]="f.login()" />
      </label>
      <label class="block">
        <span class="label">{{ t('login.password') }}</span>
        <app-password-input [field]="f.password" />
        <app-field-errors [state]="f.password()" />
      </label>
      <label class="flex items-center gap-2 text-sm">
        <input type="checkbox" [formField]="f.rememberMe" />{{ t('login.rememberMe') }}
      </label>
      <button hlmBtn size="lg" class="w-full" type="submit" [disabled]="f().submitting()">
        {{ t('login.submit') }}
      </button>
      @if (passkey.supported) {
        <div class="text-faint flex items-center gap-3 text-xs">
          <div class="flex-1 border-t"></div>
          {{ t('login.or') }}
          <div class="flex-1 border-t"></div>
        </div>
        <button
          hlmBtn
          variant="secondary"
          size="lg"
          type="button"
          class="w-full"
          [disabled]="passkey.busy()"
          (click)="withPasskey()"
        >
          <ng-icon name="lucideLock" size="14" />{{ t('login.passkey') }}
        </button>
      }
      <div class="flex justify-between text-sm">
        <a routerLink="/wachtwoord-vergeten" class="link">{{ t('login.forgot') }}</a>
        <a routerLink="/uitnodiging" class="text-muted-foreground">{{ t('login.invite') }}</a>
      </div>
    </form>
  `,
})
export class LoginPage {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly passkey = inject(PasskeyLogin);

  /** `?terug=` from the guard or the interceptor */
  readonly terug = input<string>();

  private readonly model = signal({ login: '', password: '', rememberMe: true });
  protected readonly f = form(
    this.model,
    (p) => {
      required(p.login);
      required(p.password);
    },
    {
      submission: {
        action: async (field) => {
          try {
            await this.auth.login(this.model());
            await this.done();
            return undefined;
          } catch (error) {
            return submitErrors(error, field);
          }
        },
      },
    },
  );

  protected async withPasskey(): Promise<void> {
    if (await this.passkey.run()) {
      await this.done();
    }
  }

  private async done(): Promise<void> {
    await this.router.navigateByUrl(safeReturnUrl(this.terug()));
  }
}

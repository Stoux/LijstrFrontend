import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormRoot, form, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLock } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { FieldErrors, FormError } from '../../shared/ui/form-errors';
import { PasswordInput } from '../../shared/ui/password-input';
import { submitErrors } from '../http/problem';
import { Auth } from './auth';
import { SessionRecovery } from './session-recovery';
import { PasskeyCancelled, WebAuthn } from './webauthn';

/**
 * Session expired mid-use: log in again on top of the page, so the URL, scroll position and
 * anything typed stay; the calls that hit the 401 retry afterwards.
 */
@Component({
  selector: 'app-relogin-dialog',
  imports: [
    FormRoot,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    PasswordInput,
    FieldErrors,
    FormError,
  ],
  providers: [provideIcons({ lucideLock })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 z-[60] grid place-items-center bg-black/60 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="relogin-title"
    >
      <form *transloco="let t" [formRoot]="f" class="card w-full max-w-sm p-6">
        <h2 id="relogin-title" class="h-display text-3xl">{{ t('session.title') }}</h2>
        <p class="text-muted-foreground mt-2 text-sm">{{ t('session.text') }}</p>
        <app-form-error class="mt-4 block" [state]="f()" />
        @if (passkeyFailed()) {
          <div class="card text-bad mt-4 p-3 text-sm" role="alert">
            {{ t('errors.passkey_failed') }}
          </div>
        }
        <label class="mt-4 block">
          <span class="label">{{ t('session.passwordFor', { username }) }}</span>
          <app-password-input [field]="f.password" />
          <app-field-errors [state]="f.password()" />
        </label>
        <button hlmBtn size="lg" class="mt-4 w-full" type="submit" [disabled]="f().submitting()">
          {{ t('session.continue') }}
        </button>
        @if (webauthn.supported) {
          <button
            hlmBtn
            variant="secondary"
            size="lg"
            type="button"
            class="mt-2 w-full"
            (click)="passkey()"
          >
            <ng-icon name="lucideLock" size="14" />{{ t('session.passkey') }}
          </button>
        }
        <button
          type="button"
          class="text-muted-foreground mt-3 block w-full text-center text-xs"
          (click)="switchUser()"
        >
          {{ t('session.switchUser') }}
        </button>
      </form>
    </div>
  `,
})
export class ReloginDialog {
  private readonly auth = inject(Auth);
  private readonly recovery = inject(SessionRecovery);
  private readonly router = inject(Router);
  protected readonly webauthn = inject(WebAuthn);

  protected readonly username = this.auth.me()?.username ?? '';
  protected readonly passkeyFailed = signal(false);
  private readonly model = signal({ password: '' });

  protected readonly f = form(this.model, (p) => required(p.password), {
    submission: {
      action: async (field) => {
        try {
          // they were logged in a moment ago, keep them logged in
          await this.auth.login({
            login: this.username,
            password: this.model().password,
            rememberMe: true,
          });
          this.recovery.recovered();
          return undefined;
        } catch (error) {
          return submitErrors(error, field);
        }
      },
    },
  });

  protected async passkey(): Promise<void> {
    this.passkeyFailed.set(false);
    try {
      await this.webauthn.authenticate();
      await this.auth.load();
      this.recovery.recovered();
    } catch (error) {
      if (error instanceof PasskeyCancelled) {
        return;
      }
      if (error instanceof HttpErrorResponse) {
        this.passkeyFailed.set(true);
        return;
      }
      throw error;
    }
  }

  protected async switchUser(): Promise<void> {
    const back = this.router.url;
    this.recovery.abandon();
    await this.auth.logout().catch(() => undefined);
    await this.router.navigate(['/login'], { queryParams: { terug: back } });
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { FormField, FormRoot, email, form, required } from '@angular/forms/signals';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { changePassword } from '../../core/api/fn/me/change-password';
import { Auth } from '../../core/auth/auth';
import { apiContext } from '../../core/http/api-context';
import { submitErrors } from '../../core/http/problem';
import { Notifier } from '../../core/notify/notifier';
import { Avatar } from '../../shared/ui/avatar';
import { FieldErrors, FormError } from '../../shared/ui/form-errors';
import { PasswordInput } from '../../shared/ui/password-input';
import { newPassword } from '../auth/password-rules';
import { PasskeyList } from './passkey-list';

@Component({
  selector: 'app-account-settings',
  imports: [
    FormRoot,
    FormField,
    TranslocoDirective,
    HlmButtonImports,
    Avatar,
    FieldErrors,
    FormError,
    PasswordInput,
    PasskeyList,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (auth.me(); as me) {
      <section
        *transloco="let t; prefix: 'account.settings.account'"
        class="card max-w-xl space-y-4 p-5"
      >
        <div class="flex items-center gap-4">
          <app-avatar [initials]="me.initials" [seed]="me.id" [size]="56" />
          <div class="min-w-0">
            <div class="truncate font-semibold">{{ me.displayName }}</div>
            <div class="text-muted-foreground text-xs">
              {{ t('initials', { initials: me.initials }) }}
            </div>
          </div>
        </div>

        <form [formRoot]="profile" class="space-y-4">
          <app-form-error [state]="profile()" />
          <label class="block">
            <span class="label">{{ t('username') }}</span>
            <input class="input mt-1" [value]="me.username" readonly />
          </label>
          <label class="block">
            <span class="label">{{ t('displayName') }}</span>
            <input class="input mt-1" [formField]="profile.displayName" autocomplete="name" />
            <app-field-errors [state]="profile.displayName()" />
          </label>
          <label class="block">
            <span class="label">{{ t('email') }}</span>
            <input
              class="input mt-1"
              type="email"
              [formField]="profile.email"
              autocomplete="email"
            />
            <app-field-errors [state]="profile.email()" />
          </label>
          <button
            hlmBtn
            size="sm"
            type="submit"
            [disabled]="!profileDirty() || profile().submitting()"
          >
            {{ t('save') }}
          </button>
        </form>

        <form [formRoot]="password" class="border-t pt-3">
          <div class="label mb-2">{{ t('password') }}</div>
          <app-form-error [state]="password()" />
          @if (hasPassword()) {
            <app-password-input [field]="password.current" [placeholder]="t('currentPassword')" />
            <app-field-errors [state]="password.current()" />
          }
          <app-password-input
            class="mt-1"
            [field]="password.next"
            autocomplete="new-password"
            [placeholder]="t('newPassword')"
          />
          <app-field-errors [state]="password.next()" />
          <button
            hlmBtn
            size="sm"
            variant="secondary"
            type="submit"
            class="mt-2"
            [disabled]="password().submitting()"
          >
            {{ t('changePassword') }}
          </button>
        </form>

        <app-passkey-list class="block border-t pt-3" />
      </section>
    }
  `,
})
export class AccountSettings {
  private readonly api = inject(Api);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly auth = inject(Auth);

  private readonly profileModel = linkedSignal(() => ({
    displayName: this.auth.me()?.displayName ?? '',
    email: this.auth.me()?.email ?? '',
  }));
  protected readonly profileDirty = computed(() => {
    const me = this.auth.me();
    const model = this.profileModel();
    return !!me && (model.displayName !== me.displayName || model.email !== me.email);
  });
  protected readonly profile = form(
    this.profileModel,
    (p) => {
      required(p.displayName);
      required(p.email);
      email(p.email);
    },
    {
      submission: {
        action: async (field) => {
          try {
            await this.auth.update(this.profileModel(), ['email_taken']);
            this.notifier.success(this.transloco.translate('account.settings.account.saved'));
            return undefined;
          } catch (error) {
            return submitErrors(error, field, { email_taken: field.email });
          }
        },
      },
    },
  );

  protected readonly hasPassword = computed(() => this.auth.me()?.hasPassword ?? true);
  private readonly passwordModel = signal({ current: '', next: '' });
  protected readonly password = form(
    this.passwordModel,
    (p) => {
      // a passkey-only account sets its first password without a current one
      required(p.current, { when: () => this.hasPassword() });
      newPassword(p.next);
    },
    {
      submission: {
        action: async (field) => {
          try {
            await this.api.invoke(
              changePassword,
              {
                body: {
                  currentPassword: this.hasPassword() ? this.passwordModel().current : null,
                  newPassword: this.passwordModel().next,
                },
              },
              apiContext({ inline: ['invalid_credentials', 'weak_password'] }),
            );
            this.password().reset({ current: '', next: '' });
            await this.auth.load();
            this.notifier.success(
              this.transloco.translate('account.settings.account.passwordChanged'),
            );
            return undefined;
          } catch (error) {
            return submitErrors(error, field, {
              invalid_credentials: field.current,
              weak_password: field.next,
            });
          }
        },
      },
    },
  );
}

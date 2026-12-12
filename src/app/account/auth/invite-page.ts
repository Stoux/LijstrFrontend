import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import { FormField, FormRoot, email, form, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLock } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { acceptInvite } from '../../core/api/fn/invites/accept-invite';
import { acceptInviteExisting } from '../../core/api/fn/invites/accept-invite-existing';
import { getInvite } from '../../core/api/fn/invites/get-invite';
import { Auth, LOGIN_ERRORS } from '../../core/auth/auth';
import { PasskeyCancelled, WebAuthn } from '../../core/auth/webauthn';
import { apiContext } from '../../core/http/api-context';
import { problemOf, submitErrors } from '../../core/http/problem';
import { valueOr } from '../../core/resource';
import { Avatar } from '../../shared/ui/avatar';
import { FieldErrors, FormError } from '../../shared/ui/form-errors';
import { PasswordInput } from '../../shared/ui/password-input';
import { newPassword } from './password-rules';
import { PasskeyLogin } from './passkey-login';

type Step = 'new' | 'existing' | 'passkey';

/** A brand-new account goes through the welcome steps first. */
const WELCOME = '/welkom?wie=nieuw';

@Component({
  selector: 'app-invite-page',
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
    Avatar,
  ],
  providers: [PasskeyLogin, provideIcons({ lucideLock })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invite-page.html',
})
export class InvitePage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly webauthn = inject(WebAuthn);
  protected readonly auth = inject(Auth);
  protected readonly passkey = inject(PasskeyLogin);

  readonly token = input.required<string>();

  protected readonly invite = resource({
    params: () => this.token(),
    loader: ({ params }) =>
      this.api.invoke(
        getInvite,
        { token: params },
        apiContext({ inline: ['invite_invalid', 'not_found'], noRecovery: true }),
      ),
  });

  /** unknown, used, revoked or expired; null while the invite is fine */
  protected readonly invalidReason = computed(() => {
    const error = this.invite.error();
    if (!error) {
      return null;
    }
    const problem = problemOf((error as { cause?: unknown }).cause ?? error);
    return problem?.errorCode === 'invite_invalid' ? (problem.reason ?? 'unknown') : 'unknown';
  });

  protected readonly info = computed(() => valueOr(this.invite, undefined));
  protected readonly step = linkedSignal<Step>(() =>
    this.info()?.forExistingUser ? 'existing' : 'new',
  );
  protected readonly passkeyAdding = signal(false);

  /** E-mail prefilled with the address the invite went to (changing it is fine). */
  private readonly newModel = linkedSignal(() => ({
    username: '',
    displayName: '',
    email: this.info()?.email ?? '',
    password: '',
  }));
  protected readonly newForm = form(
    this.newModel,
    (p) => {
      required(p.username);
      required(p.displayName);
      required(p.email);
      email(p.email);
      newPassword(p.password);
    },
    {
      submission: {
        action: async (field) => {
          try {
            const me = await this.api.invoke(
              acceptInvite,
              { token: this.token(), body: this.newModel() },
              apiContext({
                inline: ['username_taken', 'email_taken', 'weak_password', 'invite_invalid'],
                noRecovery: true,
              }),
            );
            this.auth.set(me);
            if (this.webauthn.supported) {
              this.step.set('passkey');
            } else {
              await this.router.navigateByUrl(WELCOME);
            }
            return undefined;
          } catch (error) {
            // this invite only joins an existing account
            if (problemOf(error)?.reason === 'existing_only') {
              this.step.set('existing');
              return undefined;
            }
            return submitErrors(error, field, {
              username_taken: field.username,
              email_taken: field.email,
              weak_password: field.password,
            });
          }
        },
      },
    },
  );

  private readonly existingModel = signal({ login: '', password: '' });
  protected readonly existingForm = form(
    this.existingModel,
    (p) => {
      required(p.login);
      required(p.password);
    },
    {
      submission: {
        // logged out, the invite takes login + password itself; a deactivated account gets
        // `account_deactivated` (only an admin brings it back)
        action: async (field) => {
          try {
            const me = await this.api.invoke(
              acceptInviteExisting,
              { token: this.token(), body: this.existingModel() },
              apiContext({ inline: [...LOGIN_ERRORS, 'invite_invalid'], noRecovery: true }),
            );
            this.auth.set(me);
            await this.router.navigateByUrl('/');
            return undefined;
          } catch (error) {
            return submitErrors(error, field);
          }
        },
      },
    },
  );

  /** Accept for the logged-in account, then into the app. */
  protected async join(): Promise<void> {
    const me = await this.api.invoke(
      acceptInviteExisting,
      { token: this.token() },
      apiContext({ inline: ['invite_invalid'] }),
    );
    this.auth.set(me);
    await this.router.navigateByUrl('/');
  }

  protected async joinWithPasskey(): Promise<void> {
    if (await this.passkey.run()) {
      await this.join();
    }
  }

  protected async addPasskey(label: string): Promise<void> {
    this.passkeyAdding.set(true);
    try {
      await this.webauthn.register(label);
      await this.router.navigateByUrl(WELCOME);
    } catch (error) {
      if (!(error instanceof PasskeyCancelled) && !(error instanceof HttpErrorResponse)) {
        throw error;
      }
    } finally {
      this.passkeyAdding.set(false);
    }
  }

  protected skipPasskey(): void {
    void this.router.navigateByUrl(WELCOME);
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
  }
}

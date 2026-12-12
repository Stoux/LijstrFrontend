import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Auth } from '../../core/auth/auth';
import { PasskeyCancelled, WebAuthn } from '../../core/auth/webauthn';

/** "Inloggen met passkey" for the login and invite screens: true when logged in. */
@Injectable()
export class PasskeyLogin {
  private readonly auth = inject(Auth);
  private readonly webauthn = inject(WebAuthn);

  readonly supported = this.webauthn.supported;
  readonly failed = signal(false);
  readonly busy = signal(false);

  async run(): Promise<boolean> {
    this.failed.set(false);
    this.busy.set(true);
    try {
      await this.webauthn.authenticate();
      await this.auth.load();
      return this.auth.loggedIn();
    } catch (error) {
      if (error instanceof PasskeyCancelled) {
        return false;
      }
      if (error instanceof HttpErrorResponse) {
        this.failed.set(true);
        return false;
      }
      throw error;
    } finally {
      this.busy.set(false);
    }
  }
}

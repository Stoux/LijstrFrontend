import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Me } from '../api/models';
import { apiContext } from '../http/api-context';

/**
 * Spring Security WebAuthn ceremonies. These endpoints come from the security filter chain, not
 * the OpenAPI spec, so they live here and nowhere else. Bodies are Spring Security's JSON.
 */
const BASE = '/api/v1/auth/webauthn';
export const WEBAUTHN_PATHS = {
  registerOptions: `${BASE}/register/options`,
  register: `${BASE}/register`,
  authenticateOptions: `${BASE}/authenticate/options`,
  login: `${BASE}/login`,
} as const;

/** The user closed the browser's passkey prompt, or no passkey matched. Not worth an error. */
export class PasskeyCancelled extends Error {
  constructor() {
    super('Passkey ceremony cancelled');
  }
}

@Injectable({ providedIn: 'root' })
export class WebAuthn {
  private readonly http = inject(HttpClient);

  readonly supported =
    typeof window !== 'undefined' &&
    'PublicKeyCredential' in window &&
    typeof PublicKeyCredential.parseCreationOptionsFromJSON === 'function';

  async register(label: string): Promise<void> {
    const options = await this.post<PublicKeyCredentialCreationOptionsJSON>(
      WEBAUTHN_PATHS.registerOptions,
      {},
    );
    const credential = await this.ceremony(() =>
      navigator.credentials.create({
        publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options),
      }),
    );
    await this.post(WEBAUTHN_PATHS.register, {
      publicKey: { credential: credential.toJSON(), label },
    });
  }

  /** Logs in with a passkey (remembered, like the password login's default) and returns the user. */
  async authenticate(): Promise<Me> {
    const options = await this.post<PublicKeyCredentialRequestOptionsJSON>(
      WEBAUTHN_PATHS.authenticateOptions,
      {},
    );
    const credential = await this.ceremony(() =>
      navigator.credentials.get({
        publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options),
      }),
    );
    return this.post<Me>(`${WEBAUTHN_PATHS.login}?rememberMe=true`, credential.toJSON(), true);
  }

  private async ceremony(run: () => Promise<Credential | null>): Promise<PublicKeyCredential> {
    try {
      const credential = await run();
      if (!credential) {
        throw new PasskeyCancelled();
      }
      return credential as PublicKeyCredential;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        throw new PasskeyCancelled();
      }
      throw error;
    }
  }

  private post<T>(url: string, body: unknown, noRecovery = false): Promise<T> {
    return firstValueFrom(
      this.http.post<T>(url, body, {
        context: apiContext({ noRecovery, inline: ['invalid_credentials'] }),
      }),
    );
  }
}

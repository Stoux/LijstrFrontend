import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Api } from '../api/api';
import { getMe } from '../api/fn/me/get-me';
import { updateMe } from '../api/fn/me/update-me';
import { login } from '../api/fn/auth/login';
import { logout } from '../api/fn/auth/logout';
import type { ErrorCode, LoginRequest, Me, UpdateMeRequest } from '../api/models';
import { apiContext } from '../http/api-context';
import { type Lang, LANGS, Language } from '../i18n/i18n';

export type Permission = 'movies' | 'shows' | 'integrations' | 'admin';

export const LOGIN_ERRORS: readonly ErrorCode[] = [
  'invalid_credentials',
  'rate_limited',
  'account_deactivated',
];

/** The logged-in user. Loaded once at startup; `null` = anonymous visitor. */
@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly api = inject(Api);
  private readonly language = inject(Language);

  private readonly _me = signal<Me | null>(null);
  readonly me = this._me.asReadonly();
  readonly loggedIn = computed(() => this._me() !== null);

  can(permission: Permission): boolean {
    return this._me()?.permissions.includes(permission) ?? false;
  }

  async load(): Promise<void> {
    try {
      this.set(await this.api.invoke(getMe, undefined, apiContext({ noRecovery: true })));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.set(null);
        return;
      }
      throw error;
    }
  }

  async login(body: LoginRequest): Promise<Me> {
    const me = await this.api.invoke(
      login,
      { body },
      apiContext({ inline: LOGIN_ERRORS, noRecovery: true }),
    );
    this.set(me);
    return me;
  }

  async logout(): Promise<void> {
    try {
      await this.api.invoke(logout, undefined, apiContext({ noRecovery: true }));
    } finally {
      this.set(null);
    }
  }

  async update(body: UpdateMeRequest, inline: readonly ErrorCode[] = []): Promise<Me> {
    const me = await this.api.invoke(updateMe, { body }, apiContext({ inline }));
    this.set(me);
    return me;
  }

  /** Switches the UI language and, when logged in, remembers it on the account. */
  async setLanguage(lang: Lang): Promise<void> {
    this.language.set(lang);
    if (this._me() && this._me()?.uiLang !== lang) {
      await this.update({ uiLang: lang });
    }
  }

  set(me: Me | null): void {
    this._me.set(me);
    const lang = me?.uiLang;
    if (lang && (LANGS as readonly string[]).includes(lang) && lang !== this.language.current()) {
      this.language.set(lang as Lang);
    }
  }
}

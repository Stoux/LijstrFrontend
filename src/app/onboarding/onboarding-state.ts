import { Injectable, computed, inject } from '@angular/core';
import { Api } from '../core/api/api';
import { finishOnboarding } from '../core/api/fn/me/finish-onboarding';
import { Auth } from '../core/auth/auth';
import { apiContext } from '../core/http/api-context';

export type OnboardingStatus = 'new' | 'existing' | 'done';

/** Whether you went through (or skipped) the welcome steps, and which flow is yours. */
@Injectable({ providedIn: 'root' })
export class OnboardingState {
  private readonly auth = inject(Auth);
  private readonly api = inject(Api);

  /** The account's status (`Me.onboarding`); null when logged out. */
  readonly status = computed<OnboardingStatus | null>(() => {
    const status = this.auth.me()?.onboarding;
    return status === 'new' || status === 'existing' || status === 'done' ? status : null;
  });

  readonly done = computed(() => !this.auth.me() || this.status() === 'done');

  /** Full years since `memberSince` (the old-Lijstr account counts), null when unknown. */
  readonly years = computed(() => {
    const since = this.auth.me()?.memberSince;
    if (!since) return null;
    const ms = Date.now() - new Date(since).getTime();
    return Math.max(0, Math.floor(ms / (365.25 * 24 * 3600 * 1000)));
  });

  /** Done right away on this device; the server's answer replaces `Me` when it lands. */
  finish(): void {
    const me = this.auth.me();
    if (!me) return;
    this.auth.set({ ...me, onboarding: 'done' });
    this.api
      .invoke(finishOnboarding, {}, apiContext({ quiet: true, noRecovery: true }))
      .then((fresh) => this.auth.set(fresh))
      .catch(() => undefined);
  }
}

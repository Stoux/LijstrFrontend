import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Me } from '../core/api/models';
import { Auth } from '../core/auth/auth';
import { apiContext } from '../core/http/api-context';

export type OnboardingStatus = 'new' | 'existing' | 'done';

/**
 * Fields the backend adds to `Me` after its M5 build (lead, 12 Dec); typed here until the API
 * sync brings them. Absent = an older backend: fall back to a per-browser flag.
 */
export interface MeOnboarding {
  onboarding?: OnboardingStatus;
  /** ISO date the account (or its old-Lijstr predecessor) started. */
  memberSince?: string;
}

export function meOnboarding(me: Me | null): MeOnboarding {
  return (me ?? {}) as MeOnboarding;
}

const key = (userId: number) => `lijstr:onboarded:${userId}`;

/** Whether you went through (or skipped) the welcome steps, and which flow is yours. */
@Injectable({ providedIn: 'root' })
export class OnboardingState {
  private readonly auth = inject(Auth);
  private readonly http = inject(HttpClient);
  private readonly bump = signal(0);

  /** The account's status; null when the backend doesn't say (then the flow is guessed). */
  readonly status = computed<OnboardingStatus | null>(() => {
    this.bump();
    const me = this.auth.me();
    if (!me) return null;
    const status = meOnboarding(me).onboarding;
    if (status) return status;
    return localStorage.getItem(key(me.id)) !== null ? 'done' : null;
  });

  readonly done = computed(() => !this.auth.me() || this.status() === 'done');

  /** Full years since `memberSince`, null when unknown. */
  readonly years = computed(() => {
    const since = meOnboarding(this.auth.me()).memberSince;
    if (!since) return null;
    const ms = Date.now() - new Date(since).getTime();
    return Math.max(0, Math.floor(ms / (365.25 * 24 * 3600 * 1000)));
  });

  finish(): void {
    const me = this.auth.me();
    if (!me) return;
    localStorage.setItem(key(me.id), new Date().toISOString());
    this.auth.set({ ...me, onboarding: 'done' } as Me);
    this.bump.update((n) => n + 1);
    // an older backend doesn't know this call yet; the local flag covers that
    void firstValueFrom(
      this.http.post('/api/v1/me/onboarding/done', null, {
        context: apiContext({ quiet: true, noRecovery: true }),
      }),
    ).catch(() => undefined);
  }
}

import { Injectable, computed, inject, signal } from '@angular/core';
import { Auth } from '../core/auth/auth';

const key = (userId: number) => `lijstr:onboarded:${userId}`;

/**
 * Whether you went through (or skipped) the welcome steps. Kept per browser until the backend
 * has a flag on the account; the dashboard nudges until then.
 */
@Injectable({ providedIn: 'root' })
export class OnboardingState {
  private readonly auth = inject(Auth);
  private readonly bump = signal(0);

  readonly done = computed(() => {
    this.bump();
    const me = this.auth.me();
    return !me || localStorage.getItem(key(me.id)) !== null;
  });

  finish(): void {
    const me = this.auth.me();
    if (me) localStorage.setItem(key(me.id), new Date().toISOString());
    this.bump.update((n) => n + 1);
  }
}

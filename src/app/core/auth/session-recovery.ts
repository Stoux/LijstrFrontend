import { Injectable, signal } from '@angular/core';

export class SessionAbandoned extends Error {
  constructor() {
    super('Session expired and the user chose to log out');
  }
}

/**
 * Mid-session 401s wait here while the re-login dialog is open. One dialog for any number of
 * failed calls; they all retry once the user is back, so the page and its input stay as they were.
 */
@Injectable({ providedIn: 'root' })
export class SessionRecovery {
  private readonly _open = signal(false);
  readonly open = this._open.asReadonly();

  private pending: Promise<void> | null = null;
  private settle: { resolve: () => void; reject: (error: Error) => void } | null = null;

  waitForRelogin(): Promise<void> {
    this.pending ??= new Promise<void>((resolve, reject) => {
      this.settle = { resolve, reject };
      this._open.set(true);
    });
    return this.pending;
  }

  recovered(): void {
    this.settle?.resolve();
    this.reset();
  }

  abandon(): void {
    this.settle?.reject(new SessionAbandoned());
    this.reset();
  }

  private reset(): void {
    this.pending = null;
    this.settle = null;
    this._open.set(false);
  }
}

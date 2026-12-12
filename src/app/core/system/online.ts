import { Injectable, signal } from '@angular/core';

/** The browser's online state, live. */
@Injectable({ providedIn: 'root' })
export class Online {
  readonly online = signal(typeof navigator === 'undefined' || navigator.onLine);

  constructor() {
    window.addEventListener('online', () => this.online.set(true));
    window.addEventListener('offline', () => this.online.set(false));
  }
}

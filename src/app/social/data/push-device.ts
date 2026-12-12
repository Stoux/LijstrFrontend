import { Injectable, computed, inject, signal } from '@angular/core';
import { SocialApi } from './social-api';

export type PushState = 'unsupported' | 'off' | 'denied' | 'on';

/** A base64url VAPID key as the bytes `pushManager.subscribe` wants. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * Web push on this device: the VAPID key from the build env, else from the server; no key or no
 * Push API (desktop Safari before 16, iOS outside the home screen) = no push UI. The Angular
 * service worker (`push-sw.js`) shows the notifications; this only (un)subscribes.
 */
@Injectable({ providedIn: 'root' })
export class PushDevice {
  private readonly api = inject(SocialApi);

  readonly state = signal<PushState>('unsupported');
  readonly busy = signal(false);
  readonly available = computed(() => this.state() !== 'unsupported');
  private key: string | null = null;
  private checked: Promise<void> | null = null;

  /** Finds out what this device can do and whether it's subscribed already. */
  check(): Promise<void> {
    return (this.checked ??= this.load());
  }

  private async load(): Promise<void> {
    if (
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
    ) {
      return;
    }
    this.key =
      LIJSTR_VAPID_PUBLIC || ((await this.api.pushKey().catch(() => null))?.publicKey ?? null);
    if (!this.key) return;
    if (Notification.permission === 'denied') {
      this.state.set('denied');
      return;
    }
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    this.state.set(sub ? 'on' : 'off');
  }

  async enable(): Promise<void> {
    if (!this.key || this.busy()) return;
    this.busy.set(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        this.state.set(permission === 'denied' ? 'denied' : 'off');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(this.key),
        }));
      const json = sub.toJSON();
      await this.api.subscribePush({
        endpoint: sub.endpoint,
        keys: { p256dh: json.keys?.['p256dh'] ?? '', auth: json.keys?.['auth'] ?? '' },
      });
      this.state.set('on');
    } finally {
      this.busy.set(false);
    }
  }

  async disable(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await this.api.unsubscribePush(sub.endpoint);
        await sub.unsubscribe();
      }
      this.state.set('off');
    } finally {
      this.busy.set(false);
    }
  }
}

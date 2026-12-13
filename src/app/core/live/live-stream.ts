import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Auth } from '../auth/auth';

export interface LiveBadge {
  inbox: number;
  sections: Record<string, number | undefined>;
}

export interface LiveFeedEvent {
  group: string;
  id: number;
}

const URL = '/api/v1/me/stream';
const MAX_BACKOFF_MS = 30_000;

/**
 * `/me/stream`: one EventSource per tab while you're logged in. It carries state events only
 * (`badge`, `feed`, later `movienight.*`), so after a reconnect the server just sends the current
 * state. The browser retries dropped connections itself (with `Last-Event-ID`); when it gives up
 * (an HTTP error) we reopen with a backoff.
 */
@Injectable({ providedIn: 'root' })
export class LiveStream {
  private readonly auth = inject(Auth);

  readonly badge = signal<LiveBadge | null>(null);
  /** The last `feed` event: something new in one of your groups. */
  readonly feed = signal<LiveFeedEvent | null>(null);
  readonly inboxCount = computed(() => this.badge()?.inbox ?? 0);

  private source: EventSource | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private backoff = 1000;
  private readonly listeners = new Map<string, Set<(data: unknown) => void>>();

  constructor() {
    effect(() => {
      if (this.auth.me()) this.open();
      else this.close();
    });
  }

  /** Other events (`movienight.*`): returns the unsubscribe. */
  on(type: string, handler: (data: unknown) => void): () => void {
    const set = this.listeners.get(type) ?? new Set();
    const isNew = !this.listeners.has(type);
    set.add(handler);
    this.listeners.set(type, set);
    if (isNew && this.source) this.attach(this.source, type);
    return () => set.delete(handler);
  }

  /** The inbox read things: lower the badge now, the next `badge` event confirms. */
  setInbox(inbox: number, sections?: LiveBadge['sections']): void {
    this.badge.update((b) => ({ inbox, sections: sections ?? b?.sections ?? {} }));
  }

  private open(): void {
    if (this.source || typeof EventSource === 'undefined') return;
    const source = new EventSource(URL);
    this.source = source;
    source.addEventListener('open', () => (this.backoff = 1000));
    source.addEventListener('badge', (e) => {
      const data = parse<LiveBadge>(e);
      if (data) this.badge.set({ inbox: data.inbox ?? 0, sections: data.sections ?? {} });
    });
    source.addEventListener('feed', (e) => {
      const data = parse<LiveFeedEvent>(e);
      if (data) this.feed.set(data);
    });
    for (const type of this.listeners.keys()) this.attach(source, type);
    source.addEventListener('error', () => {
      if (source.readyState !== EventSource.CLOSED) return;
      this.source = null;
      this.retry = setTimeout(() => {
        this.retry = null;
        if (this.auth.me()) this.open();
      }, this.backoff);
      this.backoff = Math.min(this.backoff * 2, MAX_BACKOFF_MS);
    });
  }

  private attach(source: EventSource, type: string): void {
    source.addEventListener(type, (e) => {
      const data = parse<unknown>(e);
      for (const handler of this.listeners.get(type) ?? []) handler(data);
    });
  }

  private close(): void {
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.source?.close();
    this.source = null;
    this.badge.set(null);
  }
}

function parse<T>(event: Event): T | null {
  try {
    return JSON.parse((event as MessageEvent<string>).data) as T;
  } catch {
    return null;
  }
}

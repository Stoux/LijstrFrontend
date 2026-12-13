import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Api } from '../../core/api/api';
import { answerMovieNight } from '../../core/api/fn/movie-night/answer-movie-night';
import { endMovieNight } from '../../core/api/fn/movie-night/end-movie-night';
import { joinMovieNight } from '../../core/api/fn/movie-night/join-movie-night';
import { joinMovieNightAsGuest } from '../../core/api/fn/movie-night/join-movie-night-as-guest';
import { leaveMovieNight } from '../../core/api/fn/movie-night/leave-movie-night';
import { logMovieNight } from '../../core/api/fn/movie-night/log-movie-night';
import { movieNight } from '../../core/api/fn/movie-night/movie-night';
import { movieNightDeck } from '../../core/api/fn/movie-night/movie-night-deck';
import { movieNightQuestions } from '../../core/api/fn/movie-night/movie-night-questions';
import { pickMovieNight } from '../../core/api/fn/movie-night/pick-movie-night';
import { startMovieNight } from '../../core/api/fn/movie-night/start-movie-night';
import { voteMovieNight } from '../../core/api/fn/movie-night/vote-movie-night';
import type { Answers, FilmCard, Night } from '../../core/api/models';
import { apiContext } from '../../core/http/api-context';
import { Preload, preloadAll } from '../../core/preload';
import { normalizeCode } from './night-calc';

/** Cards fetched per deck page; the next page loads when you get within this many of the end. */
const PAGE = 20;
const AHEAD = 5;
/** The polling fallback when the stream drops. */
const POLL_MS = 3000;

const tokenKey = (code: string) => `lijstr:night:${code}`;

/** Members and unknown codes both answer 404 in place (join first / no such night). */
const quiet404 = () => apiContext({ inline: ['not_found'], noRecovery: true });

/** `/filmavond/:code` opens on the night (logged in: no guest token in the call). */
export const preloadNight = preloadAll((preload, route) => {
  const code = normalizeCode(route.paramMap.get('code') ?? '');
  return code ? [preload.start(movieNight, { code }, quiet404())] : [];
});

/**
 * One movie night as this tab sees it: the live `Night` (SSE, polling when the stream drops),
 * who you are in it (`me` from the first event, or the guest token's join), and the shared deck.
 * Provided per night page; closes its stream when the page goes.
 */
@Injectable()
export class NightSession {
  private readonly api = inject(Api);
  private readonly preload = inject(Preload);

  readonly code = signal<string | null>(null);
  readonly night = signal<Night | null>(null);
  /** Your member id in this night; null until you're in. */
  readonly me = signal<number | null>(null);
  /** Guests act with this token (header, `?guest=` on the stream). */
  readonly guestToken = signal<string | null>(null);
  readonly live = signal(false);

  readonly status = computed(() => this.night()?.status ?? null);
  readonly members = computed(() => this.night()?.members ?? []);
  readonly isHost = computed(() => {
    const night = this.night();
    const me = this.me();
    return !!night && night.members.some((m) => m.id === me && m.host);
  });
  readonly self = computed(() => this.members().find((m) => m.id === this.me()) ?? null);

  /** The deck so far, in order; the same for everyone. */
  readonly deck = signal<number[]>([]);
  readonly cards = signal<Readonly<Record<string, FilmCard>>>({});
  readonly more = signal(true);
  private loadingDeck = false;

  private source: EventSource | null = null;
  private poll: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.close());
  }

  /** Opens a night by code: remembers a guest token from this browser, then connects. */
  /**
   * Opens a night by code. The API only shows a night to its members (404 otherwise, and for an
   * unknown code): null then means "join first"; a stale guest token is dropped.
   */
  async open(raw: string): Promise<Night | null> {
    const code = normalizeCode(raw);
    this.code.set(code);
    this.guestToken.set(sessionStorage.getItem(tokenKey(code)));
    try {
      const night = await this.preload.take(movieNight, this.with({ code }), this.quiet404());
      this.take(night);
      if (night.me !== null && night.me !== undefined) this.connect();
      return night;
    } catch (error) {
      if (!(error instanceof HttpErrorResponse && error.status === 404)) throw error;
      sessionStorage.removeItem(tokenKey(code));
      this.guestToken.set(null);
      return null;
    }
  }

  /** Logged in: become a member (anyone with the code may). */
  async join(): Promise<void> {
    const night = await this.api.invoke(
      joinMovieNight,
      { code: this.mustCode() },
      apiContext({ inline: ['not_found', 'conflict'] }),
    );
    this.take(night);
    this.connect();
  }

  /** No account: join with just a name; the token stays for this browser tab's session. */
  async joinAsGuest(name: string): Promise<void> {
    const code = this.mustCode();
    const res = await this.api.invoke(
      joinMovieNightAsGuest,
      { code, body: { name } },
      this.quiet404(),
    );
    sessionStorage.setItem(tokenKey(code), res.token);
    this.guestToken.set(res.token);
    this.take(res.night);
    this.connect();
  }

  async leave(): Promise<void> {
    const code = this.mustCode();
    await this.api.invoke(leaveMovieNight, this.with({ code }));
    sessionStorage.removeItem(tokenKey(code));
    this.close();
  }

  // host
  async toQuestions(): Promise<void> {
    this.take(await this.api.invoke(movieNightQuestions, { code: this.mustCode() }));
  }

  async start(): Promise<void> {
    this.take(await this.api.invoke(startMovieNight, { code: this.mustCode() }));
  }

  async pick(titleId: number): Promise<void> {
    this.take(await this.api.invoke(pickMovieNight, { code: this.mustCode(), body: { titleId } }));
  }

  async end(): Promise<void> {
    this.take(await this.api.invoke(endMovieNight, { code: this.mustCode() }));
  }

  // everyone
  async answer(answers: Answers): Promise<void> {
    await this.api.invoke(answerMovieNight, this.with({ code: this.mustCode(), body: answers }));
  }

  /** Your swipe; true when it made a match. */
  async vote(titleId: number, yes: boolean): Promise<boolean> {
    const res = await this.api.invoke(
      voteMovieNight,
      this.with({ code: this.mustCode(), titleId, body: { yes } }),
    );
    return res.match;
  }

  async log(): Promise<void> {
    await this.api.invoke(logMovieNight, { code: this.mustCode(), body: {} });
    this.night.update((n) => (n ? { ...n, logged: true } : n));
  }

  /** Makes sure the deck reaches past `position + AHEAD`. */
  async ensureDeck(position: number): Promise<void> {
    if (this.loadingDeck || !this.more() || position + AHEAD < this.deck().length) return;
    this.loadingDeck = true;
    try {
      const page = await this.api.invoke(
        movieNightDeck,
        this.with({ code: this.mustCode(), from: this.deck().length, size: PAGE }),
      );
      this.cards.update((c) => ({ ...c, ...page.titles }));
      this.deck.update((d) => {
        const next = d.slice();
        for (const slot of page.cards) next[slot.position] = slot.titleId;
        return next;
      });
      this.more.set(page.more);
    } finally {
      this.loadingDeck = false;
    }
  }

  card(titleId: number): FilmCard | null {
    return this.cards()[titleId] ?? this.night()?.titles[titleId] ?? null;
  }

  private take(night: Night): void {
    // the stream sends `me` only in its first event; keep what we know
    if (night.me !== null && night.me !== undefined) this.me.set(night.me);
    this.cards.update((c) => ({ ...c, ...night.titles }));
    this.night.set(night);
  }

  private connect(): void {
    if (this.source || typeof EventSource === 'undefined') {
      if (!this.source) this.startPolling();
      return;
    }
    const code = this.mustCode();
    const guest = this.guestToken();
    const url =
      `/api/v1/movie-nights/${encodeURIComponent(code)}/stream` +
      (guest ? `?guest=${encodeURIComponent(guest)}` : '');
    const source = new EventSource(url);
    this.source = source;
    source.addEventListener('night', (event) => {
      this.take(JSON.parse((event as MessageEvent<string>).data) as Night);
      this.live.set(true);
      this.stopPolling();
    });
    source.onerror = () => {
      // EventSource retries by itself; poll meanwhile so nothing is missed
      this.live.set(false);
      this.startPolling();
    };
  }

  private startPolling(): void {
    if (this.poll) return;
    this.poll = setInterval(() => {
      const code = this.code();
      if (code) {
        void this.api
          .invoke(movieNight, this.with({ code }), apiContext({ quiet: true, noRecovery: true }))
          .then((n) => this.take(n))
          .catch(() => undefined);
      }
    }, POLL_MS);
  }

  private stopPolling(): void {
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
  }

  private close(): void {
    this.source?.close();
    this.source = null;
    this.stopPolling();
  }

  /** Params plus the guest header when this tab is a guest. */
  private with<P extends object>(params: P): P & { 'X-Guest-Token'?: string } {
    const token = this.guestToken();
    return token ? { ...params, 'X-Guest-Token': token } : params;
  }

  private quiet404(): HttpContext {
    return quiet404();
  }

  private mustCode(): string {
    const code = this.code();
    if (!code) throw new Error('No night open');
    return code;
  }
}

import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { get, set } from 'idb-keyval';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../core/api/api';
import { setReviewerPins } from '../../core/api/fn/films/set-reviewer-pins';
import { Auth } from '../../core/auth/auth';
import { apiContext } from '../../core/http/api-context';
import { Language } from '../../core/i18n/i18n';
import type { Progress, SeriesOp, SeriesOverlay, SeriesSnapshot, UserRef } from './series-models';
import { type ShowRec, hydrateShows, withShowOp } from './show-records';

/** Bump when the cached shape changes; older caches are ignored. */
const SCHEMA = 1;

interface CachedSnapshot {
  schema: number;
  etag: string;
  body: SeriesSnapshot;
}

/** Revalidate at most this often while the app stays open. */
const FRESH_MS = 60_000;

/**
 * The group's series list, same pattern as `FilmStore`: one shared snapshot (ETag-revalidated,
 * cached in IndexedDB) plus your small overlay; writes patch your own op in place.
 */
@Injectable({ providedIn: 'root' })
export class ShowStore {
  private readonly http = inject(HttpClient);
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly language = inject(Language);

  readonly slug = signal<string | null>(null);
  readonly members = signal<readonly UserRef[]>([]);
  readonly records = signal<readonly ShowRec[]>([]);
  readonly genres = signal<Readonly<Record<string, string>>>({});
  readonly networks = signal<Readonly<Record<string, string>>>({});
  readonly overlay = signal<SeriesOverlay | null>(null);
  readonly viewerSlot = signal(-1);
  /** Bumped when a whole new snapshot lands: sorts and filters re-run, patches don't. */
  readonly epoch = signal(0);
  readonly failed = signal(false);

  readonly loaded = computed(() => this.epoch() > 0);
  readonly pins = computed(() => this.overlay()?.pins ?? []);

  private slotOf = new Map<number, number>();
  private etag: string | null = null;
  private checkedAt = 0;
  private inFlight: Promise<void> | null = null;

  open(slug: string): Promise<void> {
    if (this.slug() !== slug) {
      this.reset(slug);
    }
    if (this.loaded() && Date.now() - this.checkedAt < FRESH_MS) {
      return Promise.resolve();
    }
    return (this.inFlight ??= this.load(slug).finally(() => (this.inFlight = null)));
  }

  /** Forces the next `open` to revalidate (after writes that change others' views). */
  stale(): void {
    this.checkedAt = 0;
  }

  recordById(id: number): ShowRec | undefined {
    return this.records().find((r) => r.id === id);
  }

  slot(userId: number): number {
    return this.slotOf.get(userId) ?? -1;
  }

  /** Your new op for one show (from a write response), in place. */
  patchMine(showId: number, op: Omit<SeriesOp, 'u'>): void {
    const me = this.auth.me();
    const slot = this.viewerSlot();
    if (!me || slot < 0) {
      return;
    }
    this.records.update((list) => {
      const index = list.findIndex((r) => r.id === showId);
      if (index < 0) {
        return list;
      }
      const next = list.slice();
      next[index] = withShowOp(list[index], slot, { ...op, u: me.id });
      return next;
    });
  }

  /** Your new progress on one show (check-in, status), keeping the rest of your op. */
  patchProgress(showId: number, p: Progress): void {
    const slot = this.viewerSlot();
    if (slot < 0) {
      return;
    }
    this.records.update((list) =>
      list.map((r) => {
        if (r.id !== showId) {
          return r;
        }
        const progress = r.p.slice();
        progress[slot] = p.text || p.seen ? p : null;
        return { ...r, p: progress };
      }),
    );
  }

  async setPins(userIds: number[]): Promise<void> {
    const pins = await this.api.invoke(setReviewerPins, { body: { userIds } });
    this.overlay.update((o) => (o ? { ...o, pins } : o));
  }

  private reset(slug: string): void {
    this.slug.set(slug);
    this.records.set([]);
    this.overlay.set(null);
    this.epoch.set(0);
    this.etag = null;
    this.checkedAt = 0;
  }

  private cacheKey(slug: string): string {
    return `shows:${slug}:${this.language.current()}`;
  }

  private async load(slug: string): Promise<void> {
    if (!this.loaded()) {
      const cached = await get<CachedSnapshot>(this.cacheKey(slug)).catch(() => undefined);
      if (cached?.schema === SCHEMA && !this.loaded()) {
        this.etag = cached.etag;
        this.apply(cached.body, this.overlay());
      }
    }
    const [snapshot, overlay] = await Promise.all([
      this.fetchSnapshot(slug),
      this.fetchOverlay(slug),
    ]);
    this.failed.set(false);
    this.checkedAt = Date.now();
    if (snapshot) {
      this.apply(snapshot, overlay);
    } else if (overlay) {
      this.overlay.set(overlay);
    }
  }

  private async fetchSnapshot(slug: string): Promise<SeriesSnapshot | null> {
    const headers = this.etag ? new HttpHeaders({ 'If-None-Match': this.etag }) : undefined;
    try {
      const response = await firstValueFrom(
        this.http.get<SeriesSnapshot>(`/api/v1/groups/${encodeURIComponent(slug)}/shows`, {
          headers,
          observe: 'response',
          // we manage this cache ourselves
          cache: 'no-store',
        }),
      );
      const body = response.body as SeriesSnapshot;
      this.etag = response.headers.get('ETag');
      if (this.etag) {
        void set(this.cacheKey(slug), { schema: SCHEMA, etag: this.etag, body }).catch(
          () => undefined,
        );
      }
      return body;
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 304) {
        return null;
      }
      this.failed.set(!this.loaded());
      throw error;
    }
  }

  private fetchOverlay(slug: string): Promise<SeriesOverlay | null> {
    if (!this.auth.loggedIn()) {
      return Promise.resolve(null);
    }
    return firstValueFrom(
      this.http.get<SeriesOverlay>(`/api/v1/groups/${encodeURIComponent(slug)}/shows/me`, {
        context: apiContext({ noRecovery: true }),
      }),
    );
  }

  private apply(snapshot: SeriesSnapshot, overlay: SeriesOverlay | null): void {
    const hydrated = hydrateShows(snapshot, this.auth.me()?.id ?? null);
    this.slotOf = hydrated.slotOf;
    this.members.set(hydrated.members);
    this.viewerSlot.set(hydrated.viewerSlot);
    this.genres.set(snapshot.genres);
    this.networks.set(snapshot.networks);
    this.overlay.set(overlay);
    this.records.set(hydrated.records);
    this.epoch.update((e) => e + 1);
  }
}

import { HttpClient, type HttpContext, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { get, set } from 'idb-keyval';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../core/api/api';
import { getFilmOverlay } from '../../core/api/fn/films/get-film-overlay';
import { setReviewerPins } from '../../core/api/fn/films/set-reviewer-pins';
import type {
  FilmOverlay,
  FilmSnapshot,
  MyTitle,
  ProviderRef,
  UserRef,
} from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { apiContext } from '../../core/http/api-context';
import { Language } from '../../core/i18n/i18n';
import { type FilmRec, hydrateFilms, opAt, opOf, withOp } from './film-records';

/** Bump when the cached shape changes; older caches are ignored. */
const SCHEMA = 1;

interface CachedSnapshot {
  schema: number;
  etag: string;
  body: FilmSnapshot;
}

/** Revalidate at most this often while the app stays open. */
const FRESH_MS = 60_000;

/**
 * The group's films list: one shared snapshot (ETag-revalidated, cached in IndexedDB) plus your
 * small overlay. Opens from memory or the device cache; the network only confirms or replaces.
 * Writes elsewhere patch your own op in place (`patchMine`) without re-sorting the list.
 */
@Injectable({ providedIn: 'root' })
export class FilmStore {
  private readonly http = inject(HttpClient);
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly language = inject(Language);

  readonly slug = signal<string | null>(null);
  readonly members = signal<readonly UserRef[]>([]);
  readonly records = signal<readonly FilmRec[]>([]);
  readonly genres = signal<Readonly<Record<string, string>>>({});
  readonly people = signal<Readonly<Record<string, string>>>({});
  readonly providers = signal<Readonly<Record<string, ProviderRef>>>({});
  readonly overlay = signal<FilmOverlay | null>(null);
  readonly viewerSlot = signal(-1);
  /** Bumped when a whole new snapshot lands: sorts and filters re-run, patches don't. */
  readonly epoch = signal(0);
  readonly failed = signal(false);

  readonly loaded = computed(() => this.records().length > 0);
  readonly pins = computed(() => this.overlay()?.pins ?? []);

  private slotOf = new Map<number, number>();
  private etag: string | null = null;
  private checkedAt = 0;
  private inFlight: Promise<void> | null = null;
  private pinsChanged = 0;

  /** Opens the list for a group: memory, else device cache, then revalidates. */
  open(slug: string, background = false): Promise<void> {
    if (this.slug() !== slug) {
      this.reset(slug);
    }
    if (this.loaded() && Date.now() - this.checkedAt < FRESH_MS) {
      return Promise.resolve();
    }
    return (this.inFlight ??= this.load(slug, background).finally(() => (this.inFlight = null)));
  }

  /** Warm-up once you're in the app: no toasts, no session dialog, failures stay silent. */
  prefetch(slug: string): void {
    void this.open(slug, true).catch(() => undefined);
  }

  recordById(id: number): FilmRec | undefined {
    return this.records().find((r) => r.id === id);
  }

  /** Your new state for one title (optimistic or from a write response), in place. */
  patchMine(titleId: number, my: MyTitle): void {
    const me = this.auth.me();
    const slot = this.viewerSlot();
    if (!me || slot < 0) {
      return;
    }
    this.records.update((list) => {
      const index = list.findIndex((r) => r.id === titleId);
      if (index < 0) {
        return list;
      }
      const next = list.slice();
      next[index] = withOp(list[index], slot, opOf(my, me.id));
      return next;
    });
  }

  /** Puts back what a record held before an optimistic patch. */
  restore(rec: FilmRec): void {
    this.records.update((list) => list.map((r) => (r.id === rec.id ? rec : r)));
  }

  myOp(titleId: number) {
    const me = this.auth.me();
    const rec = this.recordById(titleId);
    const slot = this.viewerSlot();
    return me && rec && slot >= 0 ? opAt(rec, slot, me.id) : null;
  }

  async setPins(userIds: number[]): Promise<void> {
    this.pinsChanged++;
    const pins = await this.api.invoke(setReviewerPins, { body: { userIds } });
    this.pinsChanged++;
    this.overlay.update((o) => (o ? { ...o, pins } : o));
  }

  private reset(slug: string): void {
    this.slug.set(slug);
    this.records.set([]);
    this.overlay.set(null);
    this.etag = null;
    this.checkedAt = 0;
  }

  private cacheKey(slug: string): string {
    return `films:${slug}:${this.language.current()}`;
  }

  private async load(slug: string, background: boolean): Promise<void> {
    const context = apiContext({ noRecovery: background, quiet: background });
    if (!this.loaded()) {
      const cached = await get<CachedSnapshot>(this.cacheKey(slug)).catch(() => undefined);
      if (cached?.schema === SCHEMA && !this.loaded()) {
        this.etag = cached.etag;
        this.apply(cached.body, this.overlay());
      }
    }
    const pinsBefore = this.pinsChanged;
    const [snapshot, fetched] = await Promise.all([
      this.fetchSnapshot(slug, context),
      this.fetchOverlay(slug, context),
    ]);
    // pins picked while this was on its way win over the older answer
    const current = this.overlay();
    const overlay =
      fetched && current && pinsBefore !== this.pinsChanged
        ? { ...fetched, pins: current.pins }
        : fetched;
    this.failed.set(false);
    this.checkedAt = Date.now();
    if (snapshot) {
      this.apply(snapshot, overlay);
    } else if (overlay) {
      this.overlay.set(overlay);
    }
  }

  /** The snapshot when it changed, null on 304. */
  private async fetchSnapshot(slug: string, context: HttpContext): Promise<FilmSnapshot | null> {
    const headers = this.etag ? new HttpHeaders({ 'If-None-Match': this.etag }) : undefined;
    try {
      const response = await firstValueFrom(
        this.http.get<FilmSnapshot>(`/api/v1/groups/${encodeURIComponent(slug)}/films`, {
          headers,
          context,
          observe: 'response',
          // we manage this cache ourselves
          cache: 'no-store',
        }),
      );
      const body = response.body as FilmSnapshot;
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

  private fetchOverlay(slug: string, context: HttpContext): Promise<FilmOverlay | null> {
    if (!this.auth.loggedIn()) {
      return Promise.resolve(null);
    }
    return this.api.invoke(getFilmOverlay, { slug }, context);
  }

  private apply(snapshot: FilmSnapshot, overlay: FilmOverlay | null): void {
    const hydrated = hydrateFilms(snapshot, this.auth.me()?.id ?? null);
    this.slotOf = hydrated.slotOf;
    this.members.set(hydrated.members);
    this.viewerSlot.set(hydrated.viewerSlot);
    this.genres.set(snapshot.genres);
    this.people.set(snapshot.people);
    this.providers.set(snapshot.providers);
    this.overlay.set(overlay);
    this.records.set(hydrated.records);
    this.epoch.update((e) => e + 1);
  }

  slot(userId: number): number {
    return this.slotOf.get(userId) ?? -1;
  }
}

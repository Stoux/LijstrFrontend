import { HttpClient, type HttpContext, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { computed, inject, signal } from '@angular/core';
import { get, set } from 'idb-keyval';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../core/api/api';
import { setReviewerPins } from '../../core/api/fn/films/set-reviewer-pins';
import type { MyTitle, Op, UserRef } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { apiContext } from '../../core/http/api-context';
import { Language } from '../../core/i18n/i18n';
import { TitleWrites, type TitleStateListener } from '../titles/title-writes';
import { type MemberOps, type Slots, opAt, opOf, withOp } from './member-ops';

interface CachedSnapshot<S> {
  schema: number;
  etag: string;
  body: S;
}

/** Revalidate at most this often while the app stays open. */
const FRESH_MS = 60_000;

/** The overlay parts every list shares: your reviewer pins. */
export interface PinnedOverlay {
  pins: number[];
}

/**
 * A group's big list (films now, series next): one shared snapshot per group, revalidated with
 * its weak ETag (304 = keep), cached in IndexedDB so the next visit opens instantly, plus your
 * small overlay fetched every time. Writes on your own titles patch your op in place, without a
 * new `epoch` (so lists don't re-sort under you); a failed write puts the row back exactly.
 *
 * A subclass says where the snapshot and overlay live and how rows become records.
 */
export abstract class GroupListStore<
  S,
  O extends PinnedOverlay,
  R extends MemberOps,
> implements TitleStateListener {
  protected readonly http = inject(HttpClient);
  protected readonly api = inject(Api);
  protected readonly auth = inject(Auth);
  private readonly language = inject(Language);

  /** For cache keys: `films`, `shows`. */
  protected abstract readonly kind: string;
  /** Bump when the cached shape changes; older caches are ignored. */
  protected abstract readonly schema: number;
  protected abstract snapshotUrl(slug: string): string;
  protected abstract fetchOverlay(slug: string, context: HttpContext): Promise<O>;
  /** Rows into records, plus anything else the subclass keeps from the snapshot. */
  protected abstract hydrate(snapshot: S, viewerId: number | null): Slots & { records: R[] };

  readonly slug = signal<string | null>(null);
  readonly members = signal<readonly UserRef[]>([]);
  readonly records = signal<readonly R[]>([]);
  readonly overlay = signal<O | null>(null);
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

  constructor() {
    inject(TitleWrites).register(this);
  }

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

  recordById(id: number): R | undefined {
    return this.records().find((r) => r.id === id);
  }

  slot(userId: number): number {
    return this.slotOf.get(userId) ?? -1;
  }

  /** Your op on a title as the list has it (for optimistic writes), null when not in the list. */
  myOp(titleId: number): Op | null {
    const me = this.auth.me();
    const rec = this.recordById(titleId);
    const slot = this.viewerSlot();
    return me && rec && slot >= 0 ? opAt(rec, slot, me.id) : null;
  }

  /** Your reviewer pins (the same set for films and series). */
  async setPins(userIds: number[]): Promise<void> {
    this.pinsChanged++;
    const pins = await this.api.invoke(setReviewerPins, { body: { userIds } });
    this.pinsChanged++;
    this.overlay.update((o) => (o ? { ...o, pins } : o));
  }

  /** TitleWrites: your new state for one title (optimistic, answer, undo), in place. */
  apply(titleId: number, my: MyTitle): void {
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

  /** TitleWrites: remember the row before an optimistic patch, to put it back on failure. */
  hold(titleId: number): (() => void) | null {
    const rec = this.recordById(titleId);
    return rec
      ? () => this.records.update((list) => list.map((r) => (r.id === titleId ? rec : r)))
      : null;
  }

  /** The next `open` revalidates, also within FRESH_MS (after writes that change others' rows). */
  stale(): void {
    this.checkedAt = 0;
  }

  private reset(slug: string): void {
    this.slug.set(slug);
    this.records.set([]);
    this.overlay.set(null);
    this.etag = null;
    this.checkedAt = 0;
  }

  private cacheKey(slug: string): string {
    return `${this.kind}:${slug}:${this.language.current()}`;
  }

  private async load(slug: string, background: boolean): Promise<void> {
    const context = apiContext({ noRecovery: background, quiet: background });
    if (!this.loaded()) {
      const cached = await get<CachedSnapshot<S>>(this.cacheKey(slug)).catch(() => undefined);
      if (cached?.schema === this.schema && !this.loaded()) {
        this.etag = cached.etag;
        this.take(cached.body, this.overlay());
      }
    }
    const pinsBefore = this.pinsChanged;
    const [snapshot, fetched] = await Promise.all([
      this.fetchSnapshot(slug, context),
      this.auth.loggedIn() ? this.fetchOverlay(slug, context) : Promise.resolve(null),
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
      this.take(snapshot, overlay);
    } else if (overlay) {
      this.overlay.set(overlay);
    }
  }

  /** The snapshot when it changed, null on 304. */
  private async fetchSnapshot(slug: string, context: HttpContext): Promise<S | null> {
    const headers = this.etag ? new HttpHeaders({ 'If-None-Match': this.etag }) : undefined;
    try {
      const response = await firstValueFrom(
        this.http.get<S>(this.snapshotUrl(slug), {
          headers,
          context,
          observe: 'response',
          // we manage this cache ourselves
          cache: 'no-store',
        }),
      );
      const body = response.body as S;
      this.etag = response.headers.get('ETag');
      if (this.etag) {
        const entry: CachedSnapshot<S> = { schema: this.schema, etag: this.etag, body };
        void set(this.cacheKey(slug), entry).catch(() => undefined);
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

  private take(snapshot: S, overlay: O | null): void {
    const hydrated = this.hydrate(snapshot, this.auth.me()?.id ?? null);
    this.slotOf = hydrated.slotOf;
    this.members.set(hydrated.members);
    this.viewerSlot.set(hydrated.viewerSlot);
    this.overlay.set(overlay);
    this.records.set(hydrated.records);
    this.epoch.update((e) => e + 1);
  }
}

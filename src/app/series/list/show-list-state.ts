import { Injectable, computed, inject, signal, untracked } from '@angular/core';
import { today } from '../../films/data/film-records';
import { average } from '../../shared/calc/scores';
import { type Bucket, type BucketOf, buildJumpMap } from '../../shared/vlist/jump-map';
import { F_REVIEW, type ShowRec } from '../data/show-records';
import { ShowStore } from '../data/show-store';

export type ShowSort =
  'activity' | 'reviewers' | 'mine' | 'group' | 'imdb' | 'title' | 'year' | `u:${number}`;
export type ShowStatusFilter = 'all' | 'watching' | 'notStarted' | 'done';

export interface ShowFilters {
  genre: number | null;
  network: number | null;
  running: boolean;
  withReview: boolean;
  withDiscussion: boolean;
  /** On a server you may use (overlay `servers`). */
  onServer: boolean;
}

const NO_FILTERS: ShowFilters = {
  genre: null,
  network: null,
  running: false,
  withReview: false,
  withDiscussion: false,
  onServer: false,
};

/** Reviewers shown when you never picked any: the most active members. */
const DEFAULT_PINS = 6;

export type BucketLabels = (key: string) => { short: string; label: string };

/**
 * What the series list shows and in which order, alive as long as the app. Like the films list,
 * sorting re-runs on a new snapshot or a changed control, never on your own write.
 */
@Injectable({ providedIn: 'root' })
export class ShowListState {
  private readonly store = inject(ShowStore);

  readonly sort = signal<ShowSort>('activity');
  readonly direction = signal<1 | -1>(1);
  readonly status = signal<ShowStatusFilter>('all');
  readonly query = signal('');
  readonly filters = signal<ShowFilters>(NO_FILTERS);
  readonly delta = signal(false);
  readonly labels = signal<BucketLabels>((key) => ({ short: key, label: key }));

  readonly activeFilters = computed(() => {
    const f = this.filters();
    return (
      (f.genre !== null ? 1 : 0) +
      (f.network !== null ? 1 : 0) +
      (f.running ? 1 : 0) +
      (f.withReview ? 1 : 0) +
      (f.withDiscussion ? 1 : 0) +
      (f.onServer ? 1 : 0)
    );
  });

  /** Someone gave you access to a server with something on it: offer the "Op server" filter. */
  readonly hasServers = computed(() => Object.keys(this.store.overlay()?.servers ?? {}).length > 0);

  readonly pins = computed(() => {
    const saved = this.store.pins();
    if (saved.length) {
      return saved.filter((id) => this.store.slot(id) >= 0);
    }
    return this.mostActive();
  });

  /** Member slots shown as columns: you first, then your reviewers. */
  readonly slots = computed(() => {
    const viewer = this.store.viewerSlot();
    const pins = this.pins()
      .map((id) => this.store.slot(id))
      .filter((s) => s >= 0 && s !== viewer);
    return viewer >= 0 ? [viewer, ...pins] : pins;
  });
  readonly reviewerSlots = computed(() =>
    this.slots().filter((s) => s !== this.store.viewerSlot()),
  );

  readonly sorted = computed(() => {
    this.store.epoch();
    return this.order(untracked(this.store.records));
  });

  readonly jumpMap = computed<Bucket[]>(() => {
    const sorted = this.sorted();
    const records = untracked(this.store.records);
    const keyOf = this.bucketKeyOf();
    const labels = this.labels();
    return buildJumpMap(sorted.length, (i): BucketOf => {
      const key = keyOf(records[sorted[i]]);
      return { key, ...labels(key) };
    });
  });

  setFilter<K extends keyof ShowFilters>(key: K, value: ShowFilters[K]): void {
    this.filters.update((f) => ({ ...f, [key]: value }));
  }

  clearFilters(): void {
    this.filters.set(NO_FILTERS);
  }

  reviewersAverage(rec: ShowRec): number | null {
    const scores: number[] = [];
    for (const slot of this.reviewerSlots()) {
      if (rec.s[slot]) {
        scores.push(rec.s[slot] / 10);
      }
    }
    return average(scores)?.value ?? null;
  }

  private mostActive(): number[] {
    const records = this.store.records();
    const members = this.store.members();
    const viewer = this.store.viewerSlot();
    const counts = members.map((_, slot) => records.filter((r) => r.p[slot] || r.s[slot]).length);
    return members
      .map((m, slot) => ({ id: m.id, slot, n: counts[slot] }))
      .filter((m) => m.slot !== viewer && m.n > 0)
      .sort((a, b) => b.n - a.n)
      .slice(0, DEFAULT_PINS)
      .map((m) => m.id);
  }

  private matchesStatus(r: ShowRec, viewer: number): boolean {
    const status = this.status();
    if (status === 'all' || viewer < 0) {
      return true;
    }
    const p = r.p[viewer];
    switch (status) {
      case 'notStarted':
        return !p;
      case 'done':
        return p?.tier === 'done';
      default:
        return !!p && p.tier !== 'done' && p.status !== 'stopped';
    }
  }

  private order(records: readonly ShowRec[]): number[] {
    const viewer = this.store.viewerSlot();
    const reviewers = this.reviewerSlots();
    const f = this.filters();
    const q = this.query().trim().toLowerCase();
    const servers = f.onServer ? (this.store.overlay()?.servers ?? {}) : null;

    const indices: number[] = [];
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (!this.matchesStatus(r, viewer)) continue;
      if (q && !r.title.toLowerCase().includes(q) && !r.subtitle?.toLowerCase().includes(q)) {
        continue;
      }
      if (f.genre !== null && !r.genres.includes(f.genre)) continue;
      if (f.network !== null && !r.networks.includes(f.network)) continue;
      if (f.running && r.status !== 'returning') continue;
      if (f.withDiscussion && !r.comments) continue;
      if (servers && !servers[r.id]?.length) continue;
      if (f.withReview && !reviewers.some((s) => r.f[s] & F_REVIEW)) continue;
      indices.push(i);
    }

    const key = this.sortKey();
    const keys = new Float64Array(records.length);
    for (const i of indices) {
      keys[i] = key(records[i]);
    }
    const dir = this.direction();
    if (this.sort() === 'title') {
      return indices.sort((a, b) => {
        const x = records[a].sortTitle;
        const y = records[b].sortTitle;
        return (x < y ? -1 : x > y ? 1 : records[a].id - records[b].id) * dir;
      });
    }
    // numeric keys, highest first; missing values (NaN) always last
    return indices.sort((a, b) => {
      const x = keys[a];
      const y = keys[b];
      if (Number.isNaN(x) || Number.isNaN(y)) {
        return Number.isNaN(x) ? (Number.isNaN(y) ? records[b].id - records[a].id : 1) : -1;
      }
      return (y - x) * dir || records[b].id - records[a].id;
    });
  }

  private sortKey(): (r: ShowRec) => number {
    const sort = this.sort();
    const slots = this.slots();
    const viewer = this.store.viewerSlot();
    const score = (r: ShowRec, slot: number) => (slot >= 0 && r.s[slot] ? r.s[slot] / 10 : NaN);
    switch (sort) {
      case 'activity':
        return (r) => {
          let max = 0;
          for (const s of slots) {
            if (r.d[s] > max) max = r.d[s];
          }
          return max || NaN;
        };
      case 'mine':
        // your progress: furthest first, not started last
        return (r) => (viewer >= 0 && r.p[viewer] ? r.p[viewer].pct : NaN);
      case 'reviewers':
        return (r) => this.reviewersAverage(r) ?? NaN;
      case 'group':
        return (r) => r.groupAvg ?? NaN;
      case 'imdb':
        return (r) => r.imdb ?? NaN;
      case 'year':
        return (r) => r.year ?? NaN;
      case 'title':
        return () => 0;
      default: {
        const slot = this.store.slot(Number(sort.slice(2)));
        return (r) => score(r, slot);
      }
    }
  }

  private bucketKeyOf(): (r: ShowRec) => string {
    const sort = this.sort();
    const key = this.sortKey();
    switch (sort) {
      case 'title':
        return (r) => r.letter;
      case 'year':
        return (r) => (r.year ? `y${Math.floor(r.year / 10) * 10}` : 'none');
      case 'mine':
        return (r) => {
          const v = key(r);
          return Number.isNaN(v) ? 'none' : v >= 100 ? 'p100' : `p${Math.floor(v / 25) * 25}`;
        };
      case 'activity': {
        const now = today();
        return (r) => {
          const last = key(r);
          if (Number.isNaN(last)) return 'old';
          const age = now - last;
          return age <= 7 ? 'week' : age <= 31 ? 'month' : age <= 365 ? 'year' : 'old';
        };
      }
      default:
        return (r) => {
          const v = key(r);
          return Number.isNaN(v) ? 'none' : `s${Math.min(9, Math.floor(v))}`;
        };
    }
  }
}

import { Injectable, computed, inject, signal, untracked } from '@angular/core';
import { average } from '../../shared/calc/scores';
import { type Bucket, type BucketOf, buildJumpMap } from '../../shared/vlist/jump-map';
import { A_NONE, A_YES, F_REVIEW, F_WANT, type FilmRec, today } from '../data/film-records';
import { FilmStore } from '../data/film-store';

export type FilmLayout = 'list' | 'posters' | 'compact';
export type FilmSort =
  | 'activity'
  | 'title'
  | 'year'
  | 'added'
  | 'mine'
  | 'reviewers'
  | 'group'
  | 'imdb'
  | 'mc'
  | `u:${number}`;
export type SeenFilter = 'all' | 'unseen' | 'seen';

export interface FilmFilters {
  genre: number | null;
  decade: number | null;
  provider: number | null;
  person: number | null;
  withReview: boolean;
  withDiscussion: boolean;
  /** On a server you may use (overlay `servers`). */
  onServer: boolean;
}

const NO_FILTERS: FilmFilters = {
  genre: null,
  decade: null,
  provider: null,
  person: null,
  withReview: false,
  withDiscussion: false,
  onServer: false,
};

/** Reviewers shown when you never picked any: the most active members. */
const DEFAULT_PINS = 6;

/** Bucket labels come from i18n; the page hands them in. */
export type BucketLabels = (key: string) => { short: string; label: string };

/**
 * What the films list shows and in which order. Lives as long as the app, so coming back to the
 * list finds the same view. Sorting and filtering re-run on a new snapshot (`epoch`) or a changed
 * control, never on your own write patching a row (frozen order: rows don't jump away).
 */
@Injectable({ providedIn: 'root' })
export class FilmListState {
  private readonly store = inject(FilmStore);

  readonly layout = signal<FilmLayout>('list');
  readonly sort = signal<FilmSort>('activity');
  /** 1 = the natural direction of the sort (newest, highest, A-Z), -1 reversed. */
  readonly direction = signal<1 | -1>(1);
  readonly seen = signal<SeenFilter>('all');
  readonly query = signal('');
  readonly filters = signal<FilmFilters>(NO_FILTERS);
  readonly labels = signal<BucketLabels>((key) => ({ short: key, label: key }));

  readonly activeFilters = computed(() => {
    const f = this.filters();
    return (
      (f.genre !== null ? 1 : 0) +
      (f.decade !== null ? 1 : 0) +
      (f.provider !== null ? 1 : 0) +
      (f.person !== null ? 1 : 0) +
      (f.withReview ? 1 : 0) +
      (f.withDiscussion ? 1 : 0) +
      (f.onServer ? 1 : 0)
    );
  });

  /** Someone gave you access to a server with something on it: offer the "Op server" filter. */
  readonly hasServers = computed(() => Object.keys(this.store.overlay()?.servers ?? {}).length > 0);

  /** Pinned reviewers (user ids), or the most active members when you never picked. */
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

  /** Indices into `store.records()`, filtered and sorted. */
  readonly sorted = computed(() => {
    this.store.epoch();
    const records = untracked(this.store.records);
    return this.order(records);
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

  setFilter<K extends keyof FilmFilters>(key: K, value: FilmFilters[K]): void {
    this.filters.update((f) => ({ ...f, [key]: value }));
  }

  clearFilters(): void {
    this.filters.set(NO_FILTERS);
  }

  /** Reviewers' mean over your pinned reviewers (not you). */
  reviewersAverage(rec: FilmRec): number | null {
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
    const counts = members.map((_, slot) => {
      let n = 0;
      for (const r of records) {
        if (r.s[slot]) {
          n++;
        }
      }
      return n;
    });
    return members
      .map((m, slot) => ({ id: m.id, slot, n: counts[slot] }))
      .filter((m) => m.slot !== viewer && m.n > 0)
      .sort((a, b) => b.n - a.n)
      .slice(0, DEFAULT_PINS)
      .map((m) => m.id);
  }

  private order(records: readonly FilmRec[]): number[] {
    const viewer = this.store.viewerSlot();
    const slots = this.slots();
    const reviewers = this.reviewerSlots();
    const seen = this.seen();
    const f = this.filters();
    const q = this.query().trim().toLowerCase();
    const servers = f.onServer ? (this.store.overlay()?.servers ?? {}) : null;

    const indices: number[] = [];
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (viewer >= 0 && seen !== 'all' && (r.a[viewer] === A_YES) !== (seen === 'seen')) {
        continue;
      }
      if (q && !r.title.toLowerCase().includes(q) && !r.subtitle?.toLowerCase().includes(q)) {
        continue;
      }
      if (f.genre !== null && !r.genres.includes(f.genre)) continue;
      if (f.provider !== null && !r.providers.includes(f.provider)) continue;
      if (f.person !== null && !r.people.includes(f.person)) continue;
      if (f.decade !== null && (r.year === null || Math.floor(r.year / 10) * 10 !== f.decade))
        continue;
      if (f.withDiscussion && !r.comments) continue;
      if (servers && !servers[r.id]?.length) continue;
      if (f.withReview && !reviewers.some((s) => r.f[s] & F_REVIEW)) continue;
      indices.push(i);
    }

    const key = this.sortKey(slots);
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

  private sortKey(slots: readonly number[]): (r: FilmRec) => number {
    const sort = this.sort();
    const viewer = this.store.viewerSlot();
    const score = (r: FilmRec, slot: number) => (slot >= 0 && r.s[slot] ? r.s[slot] / 10 : NaN);
    switch (sort) {
      case 'activity':
        return (r) => {
          let max = 0;
          for (const s of slots) {
            if (r.d[s] > max) max = r.d[s];
          }
          return max || NaN;
        };
      case 'year':
        return (r) => r.year ?? NaN;
      case 'added':
        return (r) => r.addedAt || NaN;
      case 'mine':
        return (r) => score(r, viewer);
      case 'reviewers':
        return (r) => this.reviewersAverage(r) ?? NaN;
      case 'group':
        return (r) => r.groupAvg ?? NaN;
      case 'imdb':
        return (r) => r.imdb ?? NaN;
      case 'mc':
        return (r) => r.mc ?? NaN;
      case 'title':
        return () => 0;
      default: {
        const slot = this.store.slot(Number(sort.slice(2)));
        return (r) => score(r, slot);
      }
    }
  }

  /** Jumper buckets per sort. */
  private bucketKeyOf(): (r: FilmRec) => string {
    const sort = this.sort();
    const key = this.sortKey(this.slots());
    switch (sort) {
      case 'title':
        return (r) => r.letter;
      case 'year':
        return (r) => (r.year ? `y${Math.floor(r.year / 10) * 10}` : 'none');
      case 'added':
        return (r) =>
          r.addedAt ? `a${new Date(r.addedAt * 86_400_000).getUTCFullYear()}` : 'none';
      case 'activity': {
        const now = today();
        return (r) => {
          const last = key(r);
          if (Number.isNaN(last)) return 'old';
          const age = now - last;
          return age <= 7 ? 'week' : age <= 31 ? 'month' : age <= 365 ? 'year' : 'old';
        };
      }
      case 'mc':
        return (r) => (r.mc == null ? 'none' : `s${Math.min(9, Math.floor(r.mc / 10))}`);
      default:
        return (r) => {
          const v = key(r);
          return Number.isNaN(v) ? 'none' : `s${Math.min(9, Math.floor(v))}`;
        };
    }
  }

  /** Has anything for a member in a row (answer, score or wil zien). */
  static hasData(r: FilmRec, slot: number): boolean {
    return r.a[slot] !== A_NONE || r.s[slot] > 0 || (r.f[slot] & F_WANT) !== 0;
  }
}

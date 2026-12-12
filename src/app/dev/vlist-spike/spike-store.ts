import { Injectable, computed, signal } from '@angular/core';
import { type Bucket, buildJumpMap } from '../../shared/vlist/jump-map';
import { SPIKE_TODAY, type SpikeDto, type SpikeMember, generateFixture } from './fixture';
import {
  type SpikeSort,
  type TitleRec,
  bucketOf,
  headOf,
  hydrate,
  sortIndices,
} from './spike-data';

export const HEAD_SIZE = 60;
const DEFAULT_PINS = [1, 2, 3, 4, 5, 6];

export interface SpikeTimings {
  /** Fixture generation; stands in for the network, not part of the budgets. */
  generate: number;
  headHydrate: number;
  fullHydrate: number;
  sort: number;
}

/**
 * The list data the way the real films store will hold it: records hydrated once, sort as
 * indices, buckets from one pass. Loads like a cold start: head and full fired together, the
 * head lands first, the full list is swapped in behind it.
 */
@Injectable({ providedIn: 'root' })
export class SpikeStore {
  readonly members = signal<readonly SpikeMember[]>([]);
  readonly records = signal<readonly TitleRec[]>([]);
  readonly total = signal(0);
  readonly partial = signal(true);
  readonly today = signal(SPIKE_TODAY);
  readonly pins = signal<readonly number[]>(DEFAULT_PINS);
  readonly sort = signal<SpikeSort>('activity');
  readonly timings = signal<SpikeTimings>({ generate: 0, headHydrate: 0, fullHydrate: 0, sort: 0 });

  /** You plus the pinned reviewers. */
  readonly slots = computed(() => [0, ...this.pins()]);

  readonly sorted = computed(() => {
    const start = performance.now();
    const sorted = sortIndices(this.records(), this.sort(), this.slots());
    const sort = performance.now() - start;
    performance.measure('vlist:sort', { start, duration: sort });
    // signals can't be written while computing
    queueMicrotask(() => this.timings.update((t) => ({ ...t, sort })));
    return sorted;
  });

  /** Empty until the full list is in: buckets from the first 60 would be wrong. */
  readonly jumpMap = computed<Bucket[]>(() => {
    if (this.partial()) {
      return [];
    }
    const records = this.records();
    const sorted = this.sorted();
    const sort = this.sort();
    const slots = this.slots();
    const today = this.today();
    return buildJumpMap(sorted.length, (i) => bucketOf(records[sorted[i]], sort, slots, today));
  });

  /** Swaps the full list in; the page wraps it to keep what's on screen in place. */
  swap: (apply: () => void) => void = (apply) => apply();

  private started = false;

  load(headDelay: number, fullDelay: number): void {
    if (this.started) {
      return;
    }
    this.started = true;
    const start = performance.now();
    const full = generateFixture();
    // what the network would hand over: JSON text
    const fullJson = JSON.stringify(full);
    const headJson = JSON.stringify(headOf(full, [0, ...DEFAULT_PINS], HEAD_SIZE));
    const generate = performance.now() - start;
    this.timings.update((t) => ({ ...t, generate }));

    setTimeout(() => this.apply(headJson, true), headDelay);
    setTimeout(() => this.swap(() => this.apply(fullJson, false)), fullDelay);
  }

  private apply(json: string, partial: boolean): void {
    if (!partial || !this.records().length) {
      const name = partial ? 'head' : 'full';
      performance.mark(`vlist:${name}-arrived`);
      const start = performance.now();
      const dto = JSON.parse(json) as SpikeDto;
      const records = hydrate(dto);
      const took = performance.now() - start;
      performance.measure(`vlist:${name}-hydrate`, { start, duration: took });
      this.timings.update((t) => ({ ...t, [partial ? 'headHydrate' : 'fullHydrate']: took }));
      this.members.set(dto.members);
      this.today.set(dto.today);
      this.total.set(dto.total);
      this.records.set(records);
      this.partial.set(partial);
    }
  }
}

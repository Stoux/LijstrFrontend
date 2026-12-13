import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowUpDown, lucideSlidersHorizontal, lucideX } from '@ng-icons/lucide';
import { TranslocoDirective, translateObjectSignal } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { CurrentGroup } from '../../core/auth/current-group';
import { memberColor } from '../../films/list/cells';
import type { MemberView } from '../../films/list/film-rows';
import { bucketAt } from '../../shared/vlist/jump-map';
import { Jumper } from '../../shared/vlist/jumper';
import type { ListKey } from '../../shared/vlist/list-memory';
import { VirtualList, VirtualRow } from '../../shared/vlist/virtual-list';
import { type ShowRec, hasShowData } from '../data/show-records';
import { ShowStore } from '../data/show-store';
import { ShowListState, type ShowSort, type ShowStatusFilter } from './show-list-state';
import { type RowTexts, ShowCard, ShowTableRow } from './show-rows';

const WIDE = '(min-width: 64rem)';
const TABLE_ROW = 76;
const CARD_BASE = 70;
const CARD_LINE = 34;
const MEMORY_ID = 'series';
const tableSize = () => TABLE_ROW;

const SORTS: ShowSort[] = ['activity', 'reviewers', 'mine', 'group', 'imdb', 'title', 'year'];
const STATUSES: ShowStatusFilter[] = ['all', 'watching', 'notStarted', 'done'];

/**
 * The series reviewer list: the films list engine over the group's series snapshot. Per member
 * the series score, a season bar tinted by season scores and where they are. A show opens on
 * top of the list (child route), so closing it lands on the same row.
 */
@Component({
  selector: 'app-series-page',
  imports: [
    RouterOutlet,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    VirtualList,
    VirtualRow,
    Jumper,
    ShowCard,
    ShowTableRow,
  ],
  providers: [provideIcons({ lucideArrowUpDown, lucideSlidersHorizontal, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', '(document:keydown.escape)': 'filtersOpen.set(false)' },
  templateUrl: './series-page.html',
})
export class SeriesPage {
  protected readonly store = inject(ShowStore);
  protected readonly state = inject(ShowListState);
  protected readonly group = inject(CurrentGroup);
  private readonly injector = inject(Injector);

  protected readonly sorts = SORTS;
  protected readonly statuses = STATUSES;
  protected readonly memoryId = MEMORY_ID;
  protected readonly tableSize = tableSize;

  protected readonly list = viewChild(VirtualList);
  private readonly toolbar = viewChild<ElementRef<HTMLElement>>('toolbar');
  private readonly colHead = viewChild<ElementRef<HTMLElement>>('colHead');

  protected readonly wide = signal(matchMedia(WIDE).matches);
  protected readonly stickyTop = signal(0);
  protected readonly pickerOpen = signal(false);
  private readonly pickedPins = signal<number[] | null>(null);
  protected readonly filtersOpen = signal(false);

  private readonly bucketTexts = translateObjectSignal('list.bucket');
  private readonly rowTexts = translateObjectSignal('list.row');

  protected readonly texts = computed<RowTexts>(() => {
    const t = this.rowTexts() as Record<string, string>;
    return {
      status: {
        returning: t['returning'] ?? '',
        ended: t['ended'] ?? '',
        canceled: t['canceled'] ?? '',
      },
      seasons: (n) => (n === 1 ? t['season'] : (t['seasons'] ?? '').replace('{n}', String(n))),
      next: (code, date) => (t['next'] ?? '').replace('{code}', code).replace('{date}', date),
      avg: t['avg'] ?? '',
    };
  });

  protected readonly count = computed(() => this.state.sorted().length);
  protected readonly memberViews = computed<MemberView[]>(() =>
    this.store.members().map((m) => ({ ...m, color: memberColor(m.id, m.color) })),
  );
  protected readonly reviewers = computed(() =>
    this.memberViews().filter((_, slot) => slot !== this.store.viewerSlot()),
  );
  protected readonly genreOptions = computed(() => this.options(this.store.genres()));
  protected readonly networkOptions = computed(() => this.options(this.store.networks()));

  protected rec(i: number): ShowRec | null {
    const sorted = this.state.sorted();
    return i < sorted.length ? (this.store.records()[sorted[i]] ?? null) : null;
  }

  protected readonly rowKey = computed(() => {
    const sorted = this.state.sorted();
    const records = this.store.records();
    return (i: number): ListKey => records[sorted[i]]?.id ?? `s${i}`;
  });
  protected readonly cardSize = computed(() => {
    const sorted = this.state.sorted();
    const records = this.store.records();
    const slots = this.state.slots();
    return (i: number) => {
      const r = records[sorted[i]];
      if (!r) return CARD_BASE + CARD_LINE;
      const shown = slots.filter((s, k) => k === 0 || hasShowData(r, s)).length;
      return CARD_BASE + Math.ceil(Math.max(1, shown) / 2) * CARD_LINE;
    };
  });
  protected readonly tableColumns = computed(
    () => `minmax(14rem, 1fr) repeat(${this.state.slots().length}, 5rem) repeat(3, 4rem)`,
  );

  protected readonly viewKey = computed(() =>
    [
      this.wide(),
      this.state.sort(),
      this.state.direction(),
      this.state.status(),
      this.state.query(),
      JSON.stringify(this.state.filters()),
      this.state.slots().join(),
    ].join('|'),
  );

  protected readonly currentBucket = computed(() => {
    const list = this.list();
    if (!list || !this.count()) {
      return undefined;
    }
    return bucketAt(this.state.jumpMap(), list.firstVisible());
  });
  protected readonly titleOf = computed(() => {
    const sorted = this.state.sorted();
    const records = this.store.records();
    return (i: number) => records[sorted[i]]?.title ?? '';
  });
  protected readonly reviewersAvgOf = (rec: ShowRec) => this.state.reviewersAverage(rec);
  protected readonly pickerPins = computed(() => this.pickedPins() ?? this.state.pins());

  constructor() {
    effect(() => {
      const slug = this.group.slug();
      if (slug) {
        untracked(() => void this.store.open(slug).catch(() => undefined));
      }
    });

    effect(() => {
      const texts = this.bucketTexts() as Record<string, string>;
      this.state.labels.set((key) => {
        if (texts[key]) {
          return { label: texts[key], short: texts[`${key}Short`] ?? key };
        }
        if (key.startsWith('y')) {
          return { label: `${key.slice(1)}s`, short: `'${key.slice(3)}` };
        }
        if (key.startsWith('p')) {
          return { label: `${key.slice(1)}%`, short: `${key.slice(1)}%` };
        }
        if (key.startsWith('s')) {
          return { label: `${key.slice(1)}+`, short: key.slice(1) };
        }
        return { label: key, short: key };
      });
    });

    const media = matchMedia(WIDE);
    const onMedia = () => this.wide.set(media.matches);
    media.addEventListener('change', onMedia);
    inject(DestroyRef).onDestroy(() => media.removeEventListener('change', onMedia));

    afterRenderEffect(() => {
      this.wide();
      const toolbar = this.toolbar()?.nativeElement;
      const head = this.colHead()?.nativeElement;
      if (toolbar) {
        const top =
          parseFloat(getComputedStyle(toolbar).top) +
          toolbar.offsetHeight +
          (head?.offsetHeight ?? 0);
        if (top !== untracked(this.stickyTop)) {
          this.stickyTop.set(top);
        }
      }
    });
  }

  protected retry(): void {
    const slug = this.group.slug();
    if (slug) {
      void this.store.open(slug).catch(() => undefined);
    }
  }

  protected jump(index: number): void {
    this.list()?.jumpTo(index);
  }

  protected setSort(value: string): void {
    this.state.sort.set(value as ShowSort);
    this.state.direction.set(1);
    this.backToTop();
  }

  protected reverse(): void {
    this.state.direction.update((d) => (d === 1 ? -1 : 1));
    this.backToTop();
  }

  protected setStatus(value: ShowStatusFilter): void {
    this.state.status.set(value);
    this.backToTop();
  }

  protected setQuery(value: string): void {
    this.state.query.set(value);
    this.backToTop();
  }

  protected setNumberFilter(key: 'genre' | 'network', value: string): void {
    this.state.setFilter(key, value === '' ? null : Number(value));
    this.backToTop();
  }

  protected toggleFilter(key: 'running' | 'withReview' | 'withDiscussion' | 'onServer'): void {
    this.state.setFilter(key, !this.state.filters()[key]);
    this.backToTop();
  }

  protected isPinned(userId: number): boolean {
    return this.pickerPins().includes(userId);
  }

  protected togglePin(userId: number): void {
    const pins = this.pickerPins();
    this.pickedPins.set(
      pins.includes(userId) ? pins.filter((id) => id !== userId) : [...pins, userId],
    );
  }

  protected openPicker(): void {
    this.pickedPins.set(null);
    this.pickerOpen.set(true);
  }

  protected setAllPins(all: boolean): void {
    this.pickedPins.set(all ? this.reviewers().map((m) => m.id) : []);
  }

  protected async closePicker(): Promise<void> {
    this.pickerOpen.set(false);
    const picked = this.pickedPins();
    if (picked) {
      await this.store.setPins(picked);
      this.pickedPins.set(null);
    }
  }

  private options(map: Readonly<Record<string, string>>) {
    return Object.entries(map)
      .map(([id, name]) => ({ id: Number(id), name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** A new order starts at the top (only when the list was scrolled past its start). */
  private backToTop(): void {
    afterNextRender(
      () => {
        const list = this.list();
        if (list && window.scrollY > list.offsetOf(0) - this.stickyTop()) {
          list.jumpTo(0);
        }
      },
      { injector: this.injector },
    );
  }
}

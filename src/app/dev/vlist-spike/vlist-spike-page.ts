import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  type OnInit,
  ViewEncapsulation,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  numberAttribute,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { cardWidth, gridColumns } from '../../shared/vlist/grid';
import { bucketAt } from '../../shared/vlist/jump-map';
import { Jumper } from '../../shared/vlist/jumper';
import type { ListKey } from '../../shared/vlist/list-memory';
import { VirtualList, VirtualRow } from '../../shared/vlist/virtual-list';
import { memberColor } from './cells';
import { SpikeCard, SpikeMatrixRow, SpikePoster, SpikeSkeleton, SpikeTableRow } from './rows';
import {
  CARD_ESTIMATE,
  GRID_GAP,
  MATRIX_ROW,
  type SpikeLayout,
  type SpikeSort,
  TABLE_ROW,
  type TitleRec,
  cardHeight,
  gridCardHeight,
} from './spike-data';
import { SpikeStore } from './spike-store';

const LAYOUTS: { id: SpikeLayout; label: string }[] = [
  { id: 'hybrid', label: 'List' },
  { id: 'grid', label: 'Posters' },
  { id: 'matrix', label: 'Compact' },
];
const SORTS: { id: SpikeSort; label: string }[] = [
  { id: 'activity', label: 'Recent activity' },
  { id: 'title', label: 'Title' },
  { id: 'year', label: 'Year' },
];
const WIDE = '(min-width: 64rem)';
const GRID_COL_GAP = 12;
const MEMORY_ID = 'vlist-spike';
const tableSize = () => TABLE_ROW;
const matrixSize = () => MATRIX_ROW;

/**
 * Dev-only: the list-engine spike. One `app-virtual-list` behind the three layouts of the films
 * page on a fixture the size of the real group, loaded head-first like a cold start.
 */
@Component({
  selector: 'app-vlist-spike-page',
  imports: [
    RouterLink,
    VirtualList,
    VirtualRow,
    Jumper,
    SpikeCard,
    SpikeTableRow,
    SpikePoster,
    SpikeMatrixRow,
    SpikeSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // dev-only cell styles, loaded with this chunk instead of the global stylesheet
  encapsulation: ViewEncapsulation.None,
  styles: `
    .vl-cell {
      position: relative;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .vl-seen,
    .vl-no,
    .vl-unsure {
      color: var(--muted-foreground);
      font-weight: 400;
    }
    .vl-none {
      color: var(--faint);
      font-weight: 400;
    }
    .vl-bookmark {
      display: inline-block;
      width: 8px;
      height: 11px;
      vertical-align: -1px;
      background: var(--muted-foreground);
      clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%);
    }
    .vl-dot {
      position: absolute;
      top: -1px;
      right: -5px;
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: var(--primary);
    }
    .vl-avatar {
      display: grid;
      place-items: center;
      flex-shrink: 0;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      font-size: 8px;
      font-weight: 700;
      color: #fff;
    }
  `,
  host: { class: 'block', '[attr.data-sticky-top]': 'stickyTop()' },
  template: `
    <header class="px-4 pt-4 lg:px-8 lg:pt-8">
      <div class="label">Dev · list engine spike</div>
      <div class="flex flex-wrap items-end justify-between gap-3">
        <h1 class="h-display text-4xl lg:text-5xl">Films</h1>
        <nav class="flex rounded-ui border" aria-label="Layout">
          @for (l of layouts; track l.id) {
            <a
              [routerLink]="[]"
              [queryParams]="{ layout: l.id }"
              queryParamsHandling="merge"
              replaceUrl
              class="px-3 py-1.5 text-xs font-semibold uppercase"
              [class.bg-secondary]="l.id === layout()"
              [attr.aria-current]="l.id === layout() ? 'page' : null"
              >{{ l.label }}</a
            >
          }
        </nav>
      </div>
      <p class="text-faint mt-1 text-xs" data-testid="vlist-stats">{{ stats() }}</p>
    </header>

    <div
      #toolbar
      class="bg-background sticky z-20 mt-3 flex h-12 items-center gap-3 border-b px-4 lg:px-8"
      style="top: var(--stk)"
      data-testid="vlist-toolbar"
    >
      <select
        #sortSelect
        class="input h-8 w-auto py-0 text-sm"
        aria-label="Sort"
        [value]="store.sort()"
        [disabled]="store.partial()"
        (change)="setSort(sortSelect.value)"
      >
        @for (s of sorts; track s.id) {
          <option [value]="s.id">{{ s.label }}</option>
        }
      </select>
      <span class="text-muted-foreground text-xs" data-testid="vlist-count">
        @if (store.partial()) {
          Loading the full list…
        } @else {
          {{ count() }} titles
        }
      </span>
      @if (currentBucket(); as b) {
        <span class="h-display text-primary ml-auto text-xl" data-testid="bucket-chip">{{
          b.label
        }}</span>
      }
    </div>

    @switch (layout()) {
      @case ('grid') {
        <div #gridBox class="px-4 pt-4 pb-8 lg:px-8">
          @if (width()) {
            <app-virtual-list
              [count]="gridRows()"
              [size]="gridRowSize()"
              [key]="gridKey()"
              [overscan]="3"
              [stickyTop]="stickyTop()"
              [memoryId]="memoryId"
              [viewKey]="viewKey()"
            >
              <ng-template appVirtualRow let-row>
                <div
                  class="grid"
                  [style.column-gap.px]="colGap"
                  [style.grid-template-columns]="'repeat(' + columns() + ', minmax(0, 1fr))'"
                >
                  @for (i of rowIndices(row); track i) {
                    @let r = rec(i);
                    @if (r) {
                      <app-spike-poster
                        [rec]="r"
                        [slots]="store.slots()"
                        [everyone]="everyone()"
                        [members]="memberViews()"
                        [posterHeight]="posterHeight()"
                      />
                    } @else {
                      <app-spike-skeleton class="px-0!" [style.height.px]="posterHeight()" />
                    }
                  }
                </div>
              </ng-template>
            </app-virtual-list>
          }
        </div>
      }
      @case ('matrix') {
        <div
          #colHead
          class="bg-background sticky z-10 flex h-12 items-end border-b text-[10px]"
          style="top: calc(var(--stk) + 3rem)"
        >
          <div class="label shrink-0 truncate px-2 pb-1" [style.width.px]="titleWidth()">
            Title
            @if (currentBucket(); as b) {
              · <b class="text-primary">{{ b.label }}</b>
            }
          </div>
          <div class="min-w-0 flex-1 overflow-hidden">
            <div
              class="grid w-max items-end pb-1"
              style="transform: translateX(calc(-1 * var(--sx, 0px)))"
              [style.grid-template-columns]="matrixRest()"
            >
              <span class="label text-center">Year</span>
              @for (m of memberViews(); track m.id) {
                <span class="grid place-items-center">
                  <span class="vl-avatar" [style.background]="m.color" [attr.title]="m.name">{{
                    m.initials
                  }}</span>
                </span>
              }
              <span class="label text-center">Revs</span>
              <span class="label text-center">Group</span>
              <span class="label text-center">IMDb</span>
              <span class="label text-center">MC</span>
            </div>
          </div>
        </div>
        <div #xbox class="overflow-x-auto overscroll-x-contain pb-8" data-testid="matrix-scroller">
          <app-virtual-list
            [style.width.px]="matrixWidth()"
            [count]="count()"
            [size]="matrixSize"
            [key]="rowKey()"
            [overscan]="4"
            [stickyTop]="stickyTop()"
            [memoryId]="memoryId"
            [viewKey]="viewKey()"
            [xScroller]="xbox"
          >
            <ng-template appVirtualRow let-i>
              @let r = rec(i);
              @if (r) {
                <app-spike-matrix-row
                  [rec]="r"
                  [slots]="store.slots()"
                  [everyone]="everyone()"
                  [columns]="matrixColumns()"
                />
              } @else {
                <app-spike-skeleton class="py-1!" />
              }
            </ng-template>
          </app-virtual-list>
        </div>
      }
      @default {
        @if (wide()) {
          <div
            #colHead
            class="bg-background label sticky z-10 grid h-14 items-end border-b px-4 pb-1 lg:px-8"
            style="top: calc(var(--stk) + 3rem)"
            [style.grid-template-columns]="tableColumns()"
          >
            <span
              >Title
              @if (currentBucket(); as b) {
                · <b class="text-primary">{{ b.label }}</b>
              }
            </span>
            @for (slot of store.slots(); track slot) {
              @let m = memberViews()[slot];
              <span class="flex flex-col items-center gap-0.5">
                <span class="vl-avatar" [style.background]="m?.color">{{ m?.initials }}</span>
                {{ slot === 0 ? 'you' : m?.name }}
              </span>
            }
            <span class="text-center">Revs</span>
            <span class="text-center">Group</span>
            <span class="text-center">IMDb</span>
            <span class="text-center">MC</span>
          </div>
          <app-virtual-list
            class="mb-8"
            [count]="count()"
            [size]="tableSize"
            [key]="rowKey()"
            [overscan]="8"
            [stickyTop]="stickyTop()"
            [memoryId]="memoryId"
            [viewKey]="viewKey()"
          >
            <ng-template appVirtualRow let-i>
              @let r = rec(i);
              @if (r) {
                <app-spike-table-row
                  [rec]="r"
                  [slots]="store.slots()"
                  [everyone]="everyone()"
                  [columns]="tableColumns()"
                />
              } @else {
                <app-spike-skeleton />
              }
            </ng-template>
          </app-virtual-list>
        } @else {
          <app-virtual-list
            class="mb-8"
            [count]="count()"
            [size]="cardSize()"
            [key]="rowKey()"
            [measured]="measured()"
            [overscan]="5"
            [stickyTop]="stickyTop()"
            [memoryId]="memoryId"
            [viewKey]="viewKey()"
          >
            <ng-template appVirtualRow let-i>
              @let r = rec(i);
              @if (r) {
                <app-spike-card
                  [rec]="r"
                  [slots]="store.slots()"
                  [members]="memberViews()"
                  [expanded]="expanded().has(r.id)"
                  (toggleExpanded)="toggle(r.id)"
                />
              } @else {
                <app-spike-skeleton />
              }
            </ng-template>
          </app-virtual-list>
        }
      }
    }

    @if (!store.partial() && count()) {
      <app-jumper
        [buckets]="store.jumpMap()"
        [count]="count()"
        [active]="currentBucket()?.key ?? null"
        [titleOf]="titleOf()"
        label="Jump"
        topLabel="To the top"
        bottomLabel="To the bottom"
        (jump)="jump($event)"
      />
    }
  `,
})
export class VlistSpikePage implements OnInit {
  readonly layout = input<SpikeLayout, string | undefined>('hybrid', {
    transform: (value) => LAYOUTS.find((l) => l.id === value)?.id ?? 'hybrid',
  });
  /** Simulated network: when the head and the full list arrive (ms). */
  readonly headDelay = input(150, { transform: (v: unknown) => numberAttribute(v, 150) });
  readonly fullDelay = input(1200, { transform: (v: unknown) => numberAttribute(v, 1200) });

  protected readonly store = inject(SpikeStore);
  protected readonly layouts = LAYOUTS;
  protected readonly sorts = SORTS;
  protected readonly memoryId = MEMORY_ID;
  protected readonly colGap = GRID_COL_GAP;
  protected readonly tableSize = tableSize;
  protected readonly matrixSize = matrixSize;

  protected readonly list = viewChild(VirtualList);
  private readonly toolbar = viewChild.required<ElementRef<HTMLElement>>('toolbar');
  private readonly colHead = viewChild<ElementRef<HTMLElement>>('colHead');
  private readonly gridBox = viewChild<ElementRef<HTMLElement>>('gridBox');
  private readonly xbox = viewChild<ElementRef<HTMLElement>>('xbox');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly wide = signal(matchMedia(WIDE).matches);
  protected readonly stickyTop = signal(0);
  protected readonly width = signal(0);
  protected readonly expanded = signal<ReadonlySet<ListKey>>(new Set());

  /** The full size from the start: rows past the head are placeholders, nothing below shifts. */
  protected readonly count = computed(() =>
    this.store.partial() ? this.store.total() : this.store.sorted().length,
  );
  protected readonly everyone = computed(() => this.store.members().map((_, slot) => slot));
  protected readonly memberViews = computed(() =>
    this.store.members().map((m) => ({ ...m, color: memberColor(m.id) })),
  );
  protected readonly rowKey = computed(() => {
    const sorted = this.store.sorted();
    const records = this.store.records();
    return (i: number): ListKey => (i < sorted.length ? records[sorted[i]].id : `s${i}`);
  });
  protected readonly cardSize = computed(() => {
    const sorted = this.store.sorted();
    const records = this.store.records();
    const pins = this.store.pins();
    return (i: number) =>
      i < sorted.length ? cardHeight(records[sorted[i]], pins) : CARD_ESTIMATE;
  });
  protected readonly measured = computed(() => {
    const expanded = this.expanded();
    const key = this.rowKey();
    return (i: number) => expanded.size > 0 && expanded.has(key(i));
  });
  protected readonly tableColumns = computed(
    () => `minmax(16rem, 1fr) repeat(${this.store.slots().length}, 3.5rem) repeat(4, 4rem)`,
  );

  protected readonly columns = computed(() =>
    gridColumns(this.width(), this.wide() ? 128 : 104, GRID_COL_GAP),
  );
  private readonly cardW = computed(() => cardWidth(this.width(), this.columns(), GRID_COL_GAP));
  protected readonly posterHeight = computed(() => Math.round(this.cardW() * 1.5));
  protected readonly gridRows = computed(() => Math.ceil(this.count() / this.columns()));
  protected readonly gridRowSize = computed(() => {
    const height = gridCardHeight(this.cardW()) + GRID_GAP;
    return () => height;
  });
  protected readonly gridKey = computed(() => {
    const columns = this.columns();
    return (row: number): ListKey => `${columns}:${row}`;
  });

  protected readonly titleWidth = computed(() => (this.wide() ? 240 : 150));
  protected readonly matrixRest = computed(
    () => `48px repeat(${this.everyone().length}, 40px) repeat(4, 44px)`,
  );
  protected readonly matrixColumns = computed(() => `${this.titleWidth()}px ${this.matrixRest()}`);
  protected readonly matrixWidth = computed(
    () => this.titleWidth() + 48 + this.everyone().length * 40 + 4 * 44,
  );

  protected readonly viewKey = computed(() =>
    [
      this.layout(),
      this.wide(),
      this.store.sort(),
      this.store.pins().join(),
      this.layout() === 'grid' ? this.columns() : '',
    ].join('|'),
  );

  /**
   * Bucket of the first title on screen. In the grid the last card of the first row: a jump lands
   * on the row holding the bucket's first card, which may start with the bucket before it.
   */
  protected readonly currentBucket = computed(() => {
    const list = this.list();
    if (!list) {
      return undefined;
    }
    const first = list.firstVisible();
    const columns = this.columns();
    const index =
      this.layout() === 'grid' ? Math.min((first + 1) * columns, this.count()) - 1 : first;
    return bucketAt(this.store.jumpMap(), index);
  });
  protected readonly titleOf = computed(() => {
    const sorted = this.store.sorted();
    const records = this.store.records();
    return (i: number) => records[sorted[i]]?.title ?? '';
  });
  protected readonly stats = computed(() => {
    const t = this.store.timings();
    return [
      `${this.store.total()} titles`,
      `${this.list()?.rendered() ?? 0} rows in the DOM`,
      `hydrate ${t.fullHydrate.toFixed(1)} ms`,
      `sort ${t.sort.toFixed(1)} ms`,
    ].join(' · ');
  });

  private headMarked = false;
  private fullMarked = false;
  private observedGrid: HTMLElement | undefined;
  private observedX: HTMLElement | undefined;
  private pendingX = 0;
  private xFrame = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);

    const media = matchMedia(WIDE);
    const onMedia = () => this.wide.set(media.matches);
    media.addEventListener('change', onMedia);

    this.store.swap = (apply) => {
      const list = this.list();
      if (list) {
        list.keepAnchor(apply);
      } else {
        apply();
      }
    };

    const gridObserver = new ResizeObserver(([entry]) => {
      // width only: the URL bar showing and hiding changes the height, never the columns
      const width = Math.floor(entry.contentRect.width);
      if (width !== this.width()) {
        requestAnimationFrame(() => this.width.set(width));
      }
    });
    const onX = () => {
      this.pendingX = this.observedX?.scrollLeft ?? 0;
      this.xFrame ||= requestAnimationFrame(() => {
        this.xFrame = 0;
        this.host.style.setProperty('--sx', `${this.pendingX}px`);
      });
    };

    afterRenderEffect(() => {
      this.layout();
      this.wide();
      const toolbar = this.toolbar().nativeElement;
      const head = this.colHead()?.nativeElement;
      const top =
        parseFloat(getComputedStyle(toolbar).top) +
        toolbar.offsetHeight +
        (head?.offsetHeight ?? 0);
      if (top !== untracked(this.stickyTop)) {
        this.stickyTop.set(top);
      }

      const grid = this.gridBox()?.nativeElement;
      if (grid !== this.observedGrid) {
        if (this.observedGrid) {
          gridObserver.unobserve(this.observedGrid);
        }
        this.observedGrid = grid;
        if (grid) {
          gridObserver.observe(grid, { box: 'content-box' });
        }
      }

      // a plain passive listener: a template (scroll) binding would run change detection per event
      const xbox = this.xbox()?.nativeElement;
      if (xbox !== this.observedX) {
        this.observedX?.removeEventListener('scroll', onX);
        this.observedX = xbox;
        xbox?.addEventListener('scroll', onX, { passive: true });
        onX();
      }
    });

    afterRenderEffect(() => {
      const loaded = this.store.records().length > 0;
      const partial = this.store.partial();
      if (loaded && partial && !this.headMarked) {
        this.headMarked = true;
        performance.mark('vlist:head-rendered');
      }
      if (loaded && !partial && !this.fullMarked) {
        this.fullMarked = true;
        performance.mark('vlist:full-rendered');
      }
    });

    destroyRef.onDestroy(() => {
      media.removeEventListener('change', onMedia);
      gridObserver.disconnect();
      this.observedX?.removeEventListener('scroll', onX);
      this.store.swap = (apply) => apply();
    });
  }

  ngOnInit(): void {
    this.store.load(this.headDelay(), this.fullDelay());
  }

  protected rec(i: number): TitleRec | null {
    const sorted = this.store.sorted();
    return i < sorted.length ? this.store.records()[sorted[i]] : null;
  }

  protected rowIndices(row: number): number[] {
    const columns = this.columns();
    const from = row * columns;
    const to = Math.min(from + columns, this.count());
    return Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
  }

  protected jump(index: number): void {
    this.list()?.jumpTo(this.layout() === 'grid' ? Math.floor(index / this.columns()) : index);
  }

  protected toggle(key: ListKey): void {
    this.expanded.update((set) => {
      const next = new Set(set);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  }

  /** A new sort starts at the top (only when the list was scrolled past its start). */
  protected setSort(value: string): void {
    this.store.sort.set(value as SpikeSort);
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

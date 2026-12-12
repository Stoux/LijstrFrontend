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
import {
  lucideArrowUpDown,
  lucideLayoutGrid,
  lucideList,
  lucideSlidersHorizontal,
  lucideTable,
  lucideX,
} from '@ng-icons/lucide';
import { TranslocoDirective, translateObjectSignal } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { CurrentGroup } from '../../core/auth/current-group';
import { cardWidth, gridColumns } from '../../shared/vlist/grid';
import { bucketAt } from '../../shared/vlist/jump-map';
import { Jumper } from '../../shared/vlist/jumper';
import type { ListKey } from '../../shared/vlist/list-memory';
import { VirtualList, VirtualRow } from '../../shared/vlist/virtual-list';
import { A_NONE, type FilmRec } from '../data/film-records';
import { FilmStore } from '../data/film-store';
import { memberColor } from './cells';
import {
  BEHIND_FROM,
  type FilmLayout,
  FilmListState,
  type FilmSort,
  type SeenFilter,
} from './film-list-state';
import {
  FilmCard,
  FilmMatrixRow,
  FilmPoster,
  FilmSkeleton,
  FilmTableRow,
  type MemberView,
} from './film-rows';

const WIDE = '(min-width: 64rem)';
const GRID_COL_GAP = 12;
const GRID_ROW_GAP = 16;
const GRID_LINES = 4;
const TABLE_ROW = 64;
const MATRIX_ROW = 28;
const CARD_BASE = 70;
const CARD_LINE = 26;
const MEMORY_ID = 'films';
const tableSize = () => TABLE_ROW;
const matrixSize = () => MATRIX_ROW;

const SORTS: FilmSort[] = [
  'activity',
  'title',
  'year',
  'added',
  'mine',
  'reviewers',
  'group',
  'imdb',
  'mc',
];
const LAYOUTS: { id: FilmLayout; icon: string }[] = [
  { id: 'list', icon: 'lucideList' },
  { id: 'posters', icon: 'lucideLayoutGrid' },
  { id: 'compact', icon: 'lucideTable' },
];

/**
 * The films reviewer list: one virtual list for rows, posters and the matrix over the whole
 * group snapshot, sorted and filtered locally. A title opens as an overlay on top (child route),
 * so closing it lands on the same row.
 */
@Component({
  selector: 'app-films-page',
  imports: [
    RouterOutlet,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    VirtualList,
    VirtualRow,
    Jumper,
    FilmCard,
    FilmTableRow,
    FilmPoster,
    FilmMatrixRow,
    FilmSkeleton,
  ],
  providers: [
    provideIcons({
      lucideArrowUpDown,
      lucideLayoutGrid,
      lucideList,
      lucideSlidersHorizontal,
      lucideTable,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', '[attr.data-sticky-top]': 'stickyTop()' },
  templateUrl: './films-page.html',
})
export class FilmsPage {
  protected readonly store = inject(FilmStore);
  protected readonly state = inject(FilmListState);
  protected readonly group = inject(CurrentGroup);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly sorts = SORTS;
  protected readonly layouts = LAYOUTS;
  protected readonly seenOptions: SeenFilter[] = ['all', 'unseen', 'seen'];
  protected readonly memoryId = MEMORY_ID;
  protected readonly colGap = GRID_COL_GAP;
  protected readonly tableSize = tableSize;
  protected readonly matrixSize = matrixSize;

  protected readonly list = viewChild(VirtualList);
  private readonly toolbar = viewChild<ElementRef<HTMLElement>>('toolbar');
  private readonly colHead = viewChild<ElementRef<HTMLElement>>('colHead');
  private readonly gridBox = viewChild<ElementRef<HTMLElement>>('gridBox');
  private readonly xbox = viewChild<ElementRef<HTMLElement>>('xbox');

  protected readonly wide = signal(matchMedia(WIDE).matches);
  protected readonly stickyTop = signal(0);
  protected readonly width = signal(0);
  protected readonly pickerOpen = signal(false);
  /** Picker edits stay local until "Klaar", then one PUT. */
  private readonly pickedPins = signal<number[] | null>(null);
  protected readonly filtersOpen = signal(false);
  protected readonly personQuery = signal('');

  private readonly bucketTexts = translateObjectSignal('list.bucket');

  protected readonly count = computed(() => this.state.sorted().length);
  protected readonly memberViews = computed<MemberView[]>(() =>
    this.store.members().map((m) => ({ ...m, color: memberColor(m.id) })),
  );
  /** Everyone, you first, for the matrix. */
  protected readonly everyone = computed(() => {
    const viewer = this.store.viewerSlot();
    const all = this.store.members().map((_, slot) => slot);
    return viewer >= 0 ? [viewer, ...all.filter((s) => s !== viewer)] : all;
  });
  protected readonly reviewers = computed(() =>
    this.memberViews().filter((_, slot) => slot !== this.store.viewerSlot()),
  );
  /** Open (unanswered) titles per member, for "N achter" in the picker. */
  protected readonly behind = computed(() => {
    const records = this.store.records();
    return this.store.members().map((_, slot) => {
      let open = 0;
      for (const r of records) {
        if (r.a[slot] === A_NONE) open++;
      }
      return open;
    });
  });
  protected readonly behindFrom = BEHIND_FROM;

  protected readonly genreOptions = computed(() =>
    Object.entries(this.store.genres())
      .map(([id, name]) => ({ id: Number(id), name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );
  protected readonly providerOptions = computed(() =>
    Object.values(this.store.providers()).sort((a, b) => a.name.localeCompare(b.name)),
  );
  protected readonly decadeOptions = computed(() => {
    const decades = new Set<number>();
    for (const r of this.store.records()) {
      if (r.year) decades.add(Math.floor(r.year / 10) * 10);
    }
    return [...decades].sort((a, b) => b - a);
  });
  protected readonly personMatches = computed(() => {
    const q = this.personQuery().trim().toLowerCase();
    if (q.length < 2) {
      return [];
    }
    return Object.entries(this.store.people())
      .filter(([, name]) => name.toLowerCase().includes(q))
      .slice(0, 8)
      .map(([id, name]) => ({ id: Number(id), name }));
  });
  protected readonly personName = computed(() => {
    const id = this.state.filters().person;
    return id === null ? null : (this.store.people()[id] ?? null);
  });

  protected rec(i: number): FilmRec | null {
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
      let chips = 0;
      slots.forEach((s, k) => {
        if (k === 0 || FilmListState.hasData(r, s)) chips++;
      });
      return CARD_BASE + Math.ceil(Math.max(1, chips) / 4) * CARD_LINE;
    };
  });
  protected readonly tableColumns = computed(
    () => `minmax(16rem, 1fr) repeat(${this.state.slots().length}, 3.5rem) 5.5rem repeat(3, 4rem)`,
  );

  protected readonly columns = computed(() =>
    gridColumns(this.width(), this.wide() ? 128 : 104, GRID_COL_GAP),
  );
  private readonly cardW = computed(() => cardWidth(this.width(), this.columns(), GRID_COL_GAP));
  protected readonly posterHeight = computed(() => Math.round(this.cardW() * 1.5));
  protected readonly gridRows = computed(() => Math.ceil(this.count() / this.columns()));
  protected readonly gridRowSize = computed(() => {
    const height = this.posterHeight() + 28 + GRID_LINES * 20 + GRID_ROW_GAP;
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
      this.state.layout(),
      this.wide(),
      this.state.sort(),
      this.state.direction(),
      this.state.seen(),
      this.state.query(),
      JSON.stringify(this.state.filters()),
      this.state.slots().join(),
      this.state.layout() === 'posters' ? this.columns() : '',
    ].join('|'),
  );

  protected readonly currentBucket = computed(() => {
    const list = this.list();
    if (!list || !this.count()) {
      return undefined;
    }
    const first = list.firstVisible();
    const columns = this.columns();
    const index =
      this.state.layout() === 'posters' ? Math.min((first + 1) * columns, this.count()) - 1 : first;
    return bucketAt(this.state.jumpMap(), index);
  });
  protected readonly titleOf = computed(() => {
    const sorted = this.state.sorted();
    const records = this.store.records();
    return (i: number) => records[sorted[i]]?.title ?? '';
  });
  protected readonly reviewersAvgOf = (rec: FilmRec) => this.state.reviewersAverage(rec);

  private observedGrid: HTMLElement | undefined;
  private observedX: HTMLElement | undefined;
  private pendingX = 0;
  private xFrame = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);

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
        if (key.startsWith('a')) {
          return { label: key.slice(1), short: `'${key.slice(3)}` };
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
      this.state.layout();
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

      const grid = this.gridBox()?.nativeElement;
      if (grid !== this.observedGrid) {
        if (this.observedGrid) gridObserver.unobserve(this.observedGrid);
        this.observedGrid = grid;
        if (grid) gridObserver.observe(grid, { box: 'content-box' });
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

    destroyRef.onDestroy(() => {
      media.removeEventListener('change', onMedia);
      gridObserver.disconnect();
      this.observedX?.removeEventListener('scroll', onX);
    });
  }

  protected retry(): void {
    const slug = this.group.slug();
    if (slug) {
      void this.store.open(slug).catch(() => undefined);
    }
  }

  protected rowIndices(row: number): number[] {
    const columns = this.columns();
    const from = row * columns;
    const to = Math.min(from + columns, this.count());
    return Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
  }

  protected jump(index: number): void {
    this.list()?.jumpTo(
      this.state.layout() === 'posters' ? Math.floor(index / this.columns()) : index,
    );
  }

  protected setLayout(layout: FilmLayout): void {
    this.state.layout.set(layout);
  }

  protected setSort(value: string): void {
    this.state.sort.set(value as FilmSort);
    this.state.direction.set(1);
    this.backToTop();
  }

  protected reverse(): void {
    this.state.direction.update((d) => (d === 1 ? -1 : 1));
    this.backToTop();
  }

  protected setSeen(value: SeenFilter): void {
    this.state.seen.set(value);
    this.backToTop();
  }

  protected setQuery(value: string): void {
    this.state.query.set(value);
    this.backToTop();
  }

  protected pickPerson(id: number | null): void {
    this.state.setFilter('person', id);
    this.personQuery.set('');
    this.backToTop();
  }

  protected setNumberFilter(key: 'genre' | 'decade' | 'provider', value: string): void {
    this.state.setFilter(key, value === '' ? null : Number(value));
    this.backToTop();
  }

  protected toggleFilter(key: 'withReview' | 'withDiscussion'): void {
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

  protected readonly pickerPins = computed(() => this.pickedPins() ?? this.state.pins());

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

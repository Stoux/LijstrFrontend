import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  TemplateRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  contentChild,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { injectWindowVirtualizer } from '@tanstack/angular-virtual';
import { filter } from 'rxjs';
import { type ListAnchor, type ListKey, ListMemory } from './list-memory';

export interface VirtualRowContext {
  /** Index of the row in the list. */
  $implicit: number;
  size: number;
}

/** `<ng-template appVirtualRow let-index>`: the row template of an `app-virtual-list`. */
@Directive({ selector: 'ng-template[appVirtualRow]' })
export class VirtualRow {
  readonly template = inject<TemplateRef<VirtualRowContext>>(TemplateRef);

  static ngTemplateContextGuard(_dir: VirtualRow, ctx: unknown): ctx is VirtualRowContext {
    return ctx !== null;
  }
}

/**
 * The one engine for every big list (rows, poster grid, matrix): the window scrolls, heights come
 * from `size` (computed, so jumps land exactly), jump, anchor and restore go by index. TanStack
 * Virtual is an implementation detail of this file; the fallback engine would replace only this.
 */
@Component({
  selector: 'app-virtual-list',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    // we keep the anchor ourselves; the browser's scroll anchoring would fight it
    style: 'overflow-anchor: none',
    '[style.height.px]': 'v.getTotalSize()',
  },
  template: `
    @for (item of v.getVirtualItems(); track item.key) {
      @let measure = measured()(item.index);
      <div
        class="absolute top-0 left-0 w-full"
        style="contain: layout style"
        [attr.data-index]="item.index"
        [attr.data-key]="item.key"
        [attr.data-measure]="measure ? '' : null"
        [style.height.px]="measure ? null : item.size"
        [style.transform]="'translateY(' + (item.start - margin()) + 'px)'"
      >
        <ng-container
          *ngTemplateOutlet="row().template; context: { $implicit: item.index, size: item.size }"
        />
      </div>
    }
  `,
})
export class VirtualList {
  // defaults instead of required inputs: a page may read the list's state (`firstVisible`) from
  // bindings above it, before this element's inputs are bound
  readonly count = input(0);
  /** Exact height of row `index` in px. */
  readonly size = input<(index: number) => number>(() => 0);
  readonly key = input<(index: number) => ListKey>((index) => index);
  /** Rows whose height is only known after render (an expanded row) get measured instead. */
  readonly measured = input<(index: number) => boolean>(() => false);
  readonly overscan = input(5);
  /** Px covered by sticky bars at the top: jumps and the anchor sit right under them. */
  readonly stickyTop = input(0);
  /** Remember the place when the list goes away and restore it on return, per `viewKey`. */
  readonly memoryId = input<string>();
  readonly viewKey = input('');
  /** A sideways scroller around the rows; its `scrollLeft` is part of the place. */
  readonly xScroller = input<HTMLElement>();

  protected readonly row = contentChild.required(VirtualRow);
  /** The list's top in the page, so rows can be placed relative to it. */
  protected readonly margin = signal(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly memory = inject(ListMemory);
  /** Rows measured last render, by key, with the index they had. */
  private readonly measuredKeys = new Map<ListKey, number>();

  protected readonly v = injectWindowVirtualizer<HTMLDivElement>(() => {
    const key = this.key();
    return {
      count: this.count(),
      estimateSize: this.size(),
      // a fresh function per options change: TanStack only rebuilds its measurements when count,
      // key or margin change, and a new `size` has to count as well
      getItemKey: (index: number) => key(index),
      overscan: this.overscan(),
      scrollMargin: this.margin(),
      scrollPaddingStart: this.stickyTop(),
    };
  });

  readonly rendered = computed(() => this.v.getVirtualItems().length);
  readonly scrolling = computed(() => this.v.isScrolling());
  /** The row right under the sticky bars. */
  readonly firstVisible = computed(() => {
    // +1: WebKit scrolls in whole pixels, a jump can leave the row a fraction below the line
    const offset = (this.v.scrollOffset() ?? 0) + this.stickyTop() + 1;
    return this.v.getVirtualItemForOffset(offset)?.index ?? 0;
  });

  constructor() {
    afterNextRender(() => {
      this.measureMargin();
      // next frame: re-rendering inside the callback resizes the body again ("ResizeObserver loop")
      const observer = new ResizeObserver(() => requestAnimationFrame(() => this.measureMargin()));
      observer.observe(document.body);
      this.destroyRef.onDestroy(() => observer.disconnect());
      this.restorePlace();
    });

    afterRenderEffect(() => {
      this.v.getVirtualItems();
      const measured = this.measured();
      const key = this.key();
      // a row that stopped being measured (collapsed) gets its computed height back
      for (const [k, index] of this.measuredKeys) {
        const i = key(index) === k ? index : this.indexOf(k);
        if (i < 0 || !measured(i)) {
          this.measuredKeys.delete(k);
          if (i >= 0) {
            this.v.resizeItem(i, this.size()(i));
          }
        }
      }
      for (const el of this.host.querySelectorAll<HTMLDivElement>(':scope > [data-measure]')) {
        const index = Number(el.dataset['index']);
        this.measuredKeys.set(key(index), index);
        this.v.measureElement(el);
      }
    });

    // on the way out, not on destroy: by then the rows are gone and the page has scrolled to 0
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.savePlace());
  }

  /** Scroll so row `index` sits right under the sticky bars. Instant: long smooth scrolls render every row on the way. */
  jumpTo(index: number): void {
    // rounded up: browsers scroll in (device) pixels, and a fraction short would leave a sliver
    // of the row before peeking out under the sticky bars
    this.scrollTo(Math.ceil(this.offsetOf(index) - this.stickyTop()));
  }

  private scrollTo(offset: number): void {
    // reading `v()` applies pending option changes (a new margin) first
    const v = this.v();
    if (v.scrollElement) {
      // through TanStack, which holds writes back during iOS momentum
      v.scrollToOffset(offset);
    } else {
      // first render, before TanStack mounted (it would scroll to 0)
      window.scrollTo({ top: offset, behavior: 'instant' });
    }
  }

  /** The row under the sticky bars and its distance from the viewport top; null while empty. */
  anchor(): ListAnchor | null {
    const count = this.count();
    if (!count) {
      return null;
    }
    const size = this.size();
    const key = this.key();
    const cache = this.v().itemSizeCache;
    const top = window.scrollY + this.stickyTop();
    let offset = this.margin();
    let index = 0;
    while (index < count - 1) {
      const height = cache.get(key(index)) ?? size(index);
      if (offset + height > top) {
        break;
      }
      offset += height;
      index++;
    }
    return { key: key(index), index, delta: offset - window.scrollY };
  }

  /** Put the anchor row back at the same distance from the viewport top. A no-op when nothing above it changed. */
  restore(anchor: ListAnchor): void {
    const count = this.count();
    if (!count) {
      return;
    }
    // by key; a placeholder row's key changes on the swap, then by index
    let index = this.indexOf(anchor.key);
    if (index < 0) {
      index = Math.min(anchor.index, count - 1);
    }
    const target = this.offsetOf(index) - anchor.delta;
    if (Math.abs(target - window.scrollY) >= 1) {
      this.scrollTo(target);
    }
  }

  /** Run `update` (new data, a new order) and keep what's on screen where it is. */
  keepAnchor(update: () => void): void {
    const anchor = this.anchor();
    update();
    if (anchor) {
      afterNextRender(() => this.restore(anchor), { injector: this.injector });
    }
  }

  offsetOf(index: number): number {
    const size = this.size();
    const key = this.key();
    const cache = this.v().itemSizeCache;
    let offset = this.margin();
    for (let i = 0; i < index; i++) {
      offset += cache.get(key(i)) ?? size(i);
    }
    return offset;
  }

  private indexOf(target: ListKey): number {
    const key = this.key();
    const count = this.count();
    for (let i = 0; i < count; i++) {
      if (key(i) === target) {
        return i;
      }
    }
    return -1;
  }

  private measureMargin(): void {
    const top = this.host.getBoundingClientRect().top + window.scrollY;
    if (Math.abs(top - this.margin()) >= 0.5) {
      this.margin.set(top);
    }
  }

  private restorePlace(): void {
    const id = this.memoryId();
    if (!id || !this.count()) {
      return;
    }
    const place = this.memory.take(id, this.viewKey());
    if (place) {
      this.restore(place);
      const scroller = this.xScroller();
      if (scroller) {
        scroller.scrollLeft = place.scrollLeft;
      }
    }
  }

  private savePlace(): void {
    const id = this.memoryId();
    const anchor = this.anchor();
    if (id && anchor) {
      this.memory.save(id, {
        ...anchor,
        viewKey: this.viewKey(),
        scrollLeft: this.xScroller()?.scrollLeft ?? 0,
      });
    }
  }
}

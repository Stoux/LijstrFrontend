import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown, lucideChevronUp } from '@ng-icons/lucide';
import { type Bucket, bucketAt, bucketStartAt, scrubIndex } from './jump-map';

interface Bubble {
  y: number;
  label: string;
  title: string;
}

/**
 * The jump rail next to a big list: a tap goes to the start of a bucket, a drag scrubs through
 * every row (interpolated inside the bucket), the caps go to the top and the bottom. Inset from
 * the screen edge, where edge swipes mean "back".
 */
@Component({
  selector: 'app-jumper',
  imports: [NgIcon],
  providers: [provideIcons({ lucideChevronUp, lucideChevronDown })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fixed top-1/2 right-3 z-30 -translate-y-1/2 lg:right-4' },
  template: `
    <div
      class="bg-surface flex flex-col items-center rounded-full border py-1 shadow-lg"
      data-testid="jumper"
    >
      <button
        type="button"
        class="text-muted-foreground grid h-6 w-7 place-items-center"
        [attr.aria-label]="topLabel()"
        (click)="jump.emit(0)"
      >
        <ng-icon name="lucideChevronUp" size="14" />
      </button>
      <div
        class="flex touch-none flex-col items-center select-none"
        role="slider"
        tabindex="0"
        aria-orientation="vertical"
        [attr.aria-label]="label()"
        aria-valuemin="0"
        [attr.aria-valuemax]="buckets().length - 1"
        [attr.aria-valuenow]="activeIndex()"
        [attr.aria-valuetext]="activeBucket()?.label"
        (pointerdown)="down($event)"
        (pointermove)="move($event)"
        (pointerup)="up()"
        (pointercancel)="up()"
        (keydown)="key($event)"
      >
        @for (bucket of buckets(); track bucket.key) {
          <span
            class="grid h-4 w-7 place-items-center rounded-full text-[10px] leading-none font-semibold"
            [class]="
              bucket.key === active() ? 'bg-primary text-primary-foreground' : 'text-foreground'
            "
            >{{ bucket.short }}</span
          >
        }
      </div>
      <button
        type="button"
        class="text-muted-foreground grid h-6 w-7 place-items-center"
        [attr.aria-label]="bottomLabel()"
        (click)="jump.emit(count() - 1)"
      >
        <ng-icon name="lucideChevronDown" size="14" />
      </button>
    </div>
    @if (bubble(); as b) {
      <div
        class="bg-surface pointer-events-none fixed right-14 -translate-y-1/2 rounded-card border px-4 py-2 text-right shadow-xl"
        [style.top.px]="b.y"
        data-testid="jumper-bubble"
      >
        <div class="h-display text-primary text-3xl">{{ b.label }}</div>
        <div class="text-muted-foreground max-w-48 truncate text-xs">{{ b.title }}</div>
      </div>
    }
  `,
})
export class Jumper {
  readonly buckets = input.required<readonly Bucket[]>();
  readonly count = input.required<number>();
  /** Key of the bucket on screen now. */
  readonly active = input<string | null>(null);
  /** Title of row `index`, shown in the bubble while scrubbing. */
  readonly titleOf = input<(index: number) => string>(() => '');
  readonly label = input('');
  readonly topLabel = input('');
  readonly bottomLabel = input('');

  /** Index to jump to; at most once per animation frame while scrubbing. */
  readonly jump = output<number>();
  readonly scrubbing = output<boolean>();

  protected readonly bubble = signal<Bubble | null>(null);
  protected readonly activeIndex = computed(() =>
    this.buckets().findIndex((b) => b.key === this.active()),
  );
  protected readonly activeBucket = computed(() => this.buckets()[this.activeIndex()]);

  private rect: DOMRect | null = null;
  private startY = 0;
  private dragging = false;
  private pending = 0;
  private frame = 0;

  protected down(event: PointerEvent): void {
    const rail = event.currentTarget as HTMLElement;
    rail.setPointerCapture(event.pointerId);
    // one rect per gesture: no layout reads while dragging
    this.rect = rail.getBoundingClientRect();
    this.startY = event.clientY;
    this.dragging = false;
    this.schedule(bucketStartAt(this.buckets(), this.fraction(event.clientY)));
  }

  protected move(event: PointerEvent): void {
    if (!this.rect || (!this.dragging && Math.abs(event.clientY - this.startY) < 4)) {
      return;
    }
    if (!this.dragging) {
      this.dragging = true;
      this.scrubbing.emit(true);
    }
    const index = scrubIndex(this.buckets(), this.count(), this.fraction(event.clientY));
    this.bubble.set({
      y: event.clientY,
      label: bucketAt(this.buckets(), index)?.label ?? '',
      title: this.titleOf()(index),
    });
    this.schedule(index);
  }

  protected up(): void {
    this.rect = null;
    this.bubble.set(null);
    if (this.dragging) {
      this.dragging = false;
      this.scrubbing.emit(false);
    }
  }

  protected key(event: KeyboardEvent): void {
    const buckets = this.buckets();
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (step !== undefined && buckets.length) {
      event.preventDefault();
      const next = Math.min(buckets.length - 1, Math.max(0, this.activeIndex() + step));
      this.jump.emit(buckets[next].firstIndex);
    }
  }

  private fraction(y: number): number {
    return this.rect ? (y - this.rect.top) / this.rect.height : 0;
  }

  private schedule(index: number): void {
    this.pending = index;
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.jump.emit(this.pending);
    });
  }
}

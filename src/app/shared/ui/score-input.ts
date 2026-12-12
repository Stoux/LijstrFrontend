import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { formatScore, round1, scoreColor } from '../calc/scores';

export const SCORE_MIN = 1;
export const SCORE_MAX = 10;
/** Where ± starts from when there's no score yet. */
export const SCORE_START = 7;

/** A score one tenth up or down (or a whole point), kept within 1-10. */
export function nudgeScore(value: number | null, by: number): number {
  return Math.min(SCORE_MAX, Math.max(SCORE_MIN, round1((value ?? SCORE_START) + by)));
}

/**
 * The big score picker, the same for films and series: the number in its colour with ±1 / ±.1,
 * then a slider (`full`) or a 1-10 row (`quick`, for one-at-a-time flows). Null = no score yet.
 * Keyboard shortcuts belong to the page that owns the flow; `nudgeScore` is there for them.
 */
@Component({
  selector: 'app-score-input',
  imports: [HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block text-center' },
  template: `
    <div
      class="flex items-center justify-center"
      [class.gap-6]="mode() === 'full'"
      [class.gap-4]="mode() === 'quick'"
    >
      <div class="flex flex-col gap-2">
        @if (mode() === 'full') {
          <button hlmBtn variant="secondary" size="sm" type="button" (click)="nudge(-1)">−1</button>
        }
        <button hlmBtn variant="secondary" size="sm" type="button" (click)="nudge(-0.1)">
          −.1
        </button>
      </div>
      <output
        class="h-display tabular-nums"
        [class.w-40]="mode() === 'full'"
        [class.text-8xl]="mode() === 'full'"
        [class.w-32]="mode() === 'quick'"
        [class.text-7xl]="mode() === 'quick'"
        [style.color]="color()"
        aria-live="polite"
        data-testid="score-value"
        >{{ text() }}</output
      >
      <div class="flex flex-col gap-2">
        @if (mode() === 'full') {
          <button hlmBtn variant="secondary" size="sm" type="button" (click)="nudge(1)">+1</button>
        }
        <button hlmBtn variant="secondary" size="sm" type="button" (click)="nudge(0.1)">+.1</button>
      </div>
    </div>
    @if (mode() === 'full') {
      <input
        #range
        type="range"
        min="1"
        max="10"
        step="0.1"
        class="mt-5 w-full accent-[var(--primary)]"
        [attr.aria-label]="label()"
        [value]="value() ?? start"
        (input)="value.set(round(range.value))"
      />
    } @else {
      <div class="mt-4 grid grid-cols-5 gap-1.5" role="group" [attr.aria-label]="label()">
        @for (n of whole; track n) {
          <button hlmBtn variant="secondary" size="sm" type="button" (click)="value.set(n)">
            {{ n }}
          </button>
        }
      </div>
    }
  `,
})
export class ScoreInput {
  readonly value = model<number | null>(null);
  /** Accessible name of the slider / number row. */
  readonly label = input('');
  readonly mode = input<'full' | 'quick'>('full');

  protected readonly start = SCORE_START;
  protected readonly whole = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  protected readonly text = computed(() => formatScore(this.value()));
  protected readonly color = computed(() => {
    const v = this.value();
    return v === null ? 'var(--faint)' : scoreColor(v);
  });

  protected nudge(by: number): void {
    this.value.set(nudgeScore(this.value(), by));
  }

  protected round(value: string): number {
    return round1(Number(value));
  }
}

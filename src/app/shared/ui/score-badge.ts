import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatScore, scoreColor } from '../calc/scores';

/** A score on its own colour ("solid"), or just coloured text. */
@Component({
  selector: 'app-score-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'inline-grid min-w-10 place-items-center rounded-ui px-1.5 py-0.5 text-sm font-bold tabular-nums',
    '[style.background]': "solid() ? color() : 'transparent'",
    '[style.color]': "solid() ? 'oklch(0.18 0.02 260)' : color()",
  },
  template: `{{ text() }}`,
})
export class ScoreBadge {
  readonly score = input.required<number>();
  readonly solid = input(true);

  protected readonly color = computed(() => scoreColor(this.score()));
  protected readonly text = computed(() => formatScore(this.score()));
}

/** "+1.6" / "−0.5", coloured good or bad. */
@Component({
  selector: 'app-score-delta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'text-[11px] font-semibold tabular-nums',
    '[class.text-good]': 'value() >= 0',
    '[class.text-bad]': 'value() < 0',
  },
  template: `{{ text() }}`,
})
export class ScoreDelta {
  readonly value = input.required<number>();
  protected readonly text = computed(() => {
    const v = this.value();
    return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);
  });
}

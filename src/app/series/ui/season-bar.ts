import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { seasonBarStyle } from '../calc/series-display';
import type { Bar } from '../data/series-models';

/**
 * Progress split per season, the seen part tinted by that season's score. One element with a
 * gradient (no child per season), cheap enough for every cell of the big list.
 */
@Component({
  selector: 'app-season-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full rounded-full',
    '[style.height.px]': 'height()',
    '[style.background]': 'style().background',
    '[style.mask-image]': 'style().mask',
    role: 'img',
    '[attr.aria-label]': 'label() || null',
    '[attr.title]': 'label() || null',
  },
  template: ``,
})
export class SeasonBar {
  readonly bars = input.required<readonly Bar[]>();
  /** Aired episodes per season, for proportional widths; equal widths when absent. */
  readonly widths = input<readonly number[] | undefined>(undefined);
  readonly height = input(5);
  readonly label = input('');

  protected readonly style = computed(() => seasonBarStyle(this.bars(), this.widths()));
}

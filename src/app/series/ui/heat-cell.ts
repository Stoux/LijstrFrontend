import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { HeatView } from '../calc/series-display';

/** One heatmap cell: fill from the left, colour, number (italic when calculated), dot. */
@Component({
  selector: 'app-heat-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'bg-surface-2 relative grid place-items-center overflow-hidden rounded-[3px]',
    '[style.height.px]': 'height()',
    '[class.opacity-45]': 'view().empty',
    '[style.outline]': "mine() && !view().empty ? '2px solid var(--foreground)' : null",
    '[style.outline-offset.px]': '-2',
  },
  template: `
    @if (!view().empty) {
      <span
        class="absolute inset-y-0 left-0"
        [style.width.%]="view().fill"
        [style.background]="view().colour"
      ></span>
      @if (view().text) {
        <span
          class="num relative leading-none font-bold"
          [style.font-size.px]="height() >= 30 ? 11 : 9"
          [class.italic]="view().italic"
          [style.opacity]="view().dim ? 0.75 : 1"
          [style.color]="view().dark ? '#0c0b0d' : 'var(--foreground)'"
          >{{ view().text }}</span
        >
      }
    }
    @if (view().review) {
      <span class="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-white shadow"></span>
    }
  `,
})
export class HeatCellView {
  readonly view = input.required<HeatView>();
  readonly height = input(38);
  readonly mine = input(false);
}

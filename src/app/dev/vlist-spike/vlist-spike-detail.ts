import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  input,
  numberAttribute,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { SpikeStore } from './spike-store';

/** Dev-only stand-in for the title page, to test the way back to the list. */
@Component({
  selector: 'app-vlist-spike-detail',
  imports: [HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-4 p-4 lg:p-8">
      <div class="label">Dev · title</div>
      <h1 class="h-display text-4xl">{{ title() }}</h1>
      <button hlmBtn variant="secondary" type="button" (click)="location.back()">Back</button>
    </section>
  `,
})
export class VlistSpikeDetail {
  readonly id = input.required({ transform: numberAttribute });

  protected readonly location = inject(Location);
  private readonly store = inject(SpikeStore);
  protected readonly title = computed(
    () => this.store.records().find((r) => r.id === this.id())?.title ?? `#${this.id()}`,
  );

  constructor() {
    afterNextRender(() => window.scrollTo(0, 0));
  }
}

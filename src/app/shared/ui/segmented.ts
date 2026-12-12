import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

/** A small one-of-n switch (period, Alles / Films / Series), as on the prototype. */
@Component({
  selector: 'app-segmented',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-surface-2 inline-flex gap-1 rounded-ui p-1 text-sm', role: 'group' },
  template: `
    @for (o of options(); track o.id) {
      <button
        type="button"
        class="rounded-ui px-3 py-1"
        [class]="
          value() === o.id
            ? 'bg-background font-semibold shadow'
            : 'text-muted-foreground hover:text-foreground'
        "
        [attr.aria-pressed]="value() === o.id"
        (click)="value.set(o.id)"
      >
        {{ o.label }}
      </button>
    }
  `,
})
export class Segmented<T extends string> {
  readonly options = input.required<readonly SegmentedOption<T>[]>();
  readonly value = model.required<T>();
}

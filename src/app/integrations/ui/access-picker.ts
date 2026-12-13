import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import type { UserRef } from '../../core/api/models';
import { Avatar } from '../../shared/ui/avatar';

/** Who may use a connection: one chip per person, on = access. */
@Component({
  selector: 'app-access-picker',
  imports: [Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap gap-2', 'data-testid': 'access-picker' },
  template: `
    @for (u of people(); track u.id) {
      <button
        type="button"
        class="chip py-1!"
        [class.chip-on]="selected().includes(u.id)"
        [attr.aria-pressed]="selected().includes(u.id)"
        (click)="toggle(u.id)"
      >
        <app-avatar [initials]="u.initials" [seed]="u.id" [color]="u.color" [size]="16" />
        {{ u.displayName }}
      </button>
    }
  `,
})
export class AccessPicker {
  readonly people = input.required<readonly UserRef[]>();
  readonly selected = model<number[]>([]);

  protected toggle(id: number): void {
    this.selected.update((list) =>
      list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
    );
  }
}

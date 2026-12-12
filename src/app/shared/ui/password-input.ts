import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { FormField, type FieldTree } from '@angular/forms/signals';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideEye, lucideEyeOff } from '@ng-icons/lucide';
import { TranslocoPipe } from '@jsverse/transloco';

/** Password field with a show/hide eye, as on the prototype's login screen. */
@Component({
  selector: 'app-password-input',
  imports: [FormField, NgIcon, TranslocoPipe],
  providers: [provideIcons({ lucideEye, lucideEyeOff })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block' },
  template: `
    <input
      class="input mt-1 pr-10"
      [type]="visible() ? 'text' : 'password'"
      [formField]="field()"
      [attr.autocomplete]="autocomplete()"
      [attr.id]="inputId() || null"
      [attr.placeholder]="placeholder() || null"
      [attr.aria-label]="placeholder() || null"
      [attr.aria-invalid]="field()().touched() && field()().invalid()"
    />
    <button
      type="button"
      class="text-muted-foreground absolute top-1/2 right-3 mt-0.5 -translate-y-1/2"
      [attr.aria-label]="(visible() ? 'shell.hidePassword' : 'shell.showPassword') | transloco"
      (click)="visible.set(!visible())"
    >
      <ng-icon [name]="visible() ? 'lucideEyeOff' : 'lucideEye'" size="16" />
    </button>
  `,
})
export class PasswordInput {
  readonly field = input.required<FieldTree<string>>();
  readonly autocomplete = input<string>('current-password');
  readonly inputId = input<string>();
  /** for fields without a visible label */
  readonly placeholder = input<string>();
  protected readonly visible = signal(false);
}

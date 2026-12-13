import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';

/**
 * A destructive action that asks first: the link turns into the question with the action and
 * Annuleren, in place. Escape cancels.
 */
@Component({
  selector: 'app-confirm-button',
  imports: [TranslocoPipe, HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block', '(keydown.escape)': 'asking.set(false)' },
  template: `
    @if (asking()) {
      <span class="flex flex-wrap items-center gap-2 text-sm" role="group">
        <span>{{ question() }}</span>
        <button
          hlmBtn
          size="sm"
          variant="destructive"
          type="button"
          [disabled]="disabled()"
          (click)="asking.set(false); confirmed.emit()"
          data-testid="confirm-yes"
        >
          {{ action() }}
        </button>
        <button hlmBtn size="sm" variant="secondary" type="button" (click)="asking.set(false)">
          {{ 'shell.cancel' | transloco }}
        </button>
      </span>
    } @else {
      <button
        type="button"
        [class]="linkClass()"
        [disabled]="disabled()"
        [attr.aria-label]="label() || null"
        (click)="asking.set(true)"
      >
        <ng-content />
      </button>
    }
  `,
})
export class ConfirmButton {
  /** "Uitnodiging intrekken?" */
  readonly question = input.required<string>();
  /** The confirm button's text, e.g. "Intrekken". */
  readonly action = input.required<string>();
  readonly label = input('');
  readonly disabled = input(false);
  readonly linkClass = input('text-bad text-xs');
  readonly confirmed = output();

  protected readonly asking = signal(false);
}

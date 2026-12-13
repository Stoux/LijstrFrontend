import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { setRatingVisibility } from '../../core/api/fn/titles/set-rating-visibility';
import { Auth } from '../../core/auth/auth';

/**
 * "· alleen leden" on a members-only review, and the admin's switch next to it. Flipped here; the
 * page's data catches up on its next load.
 */
@Component({
  selector: 'app-review-visibility',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (current() === 'members') {
      <span class="text-muted-foreground">· {{ 'thread.membersOnlyTag' | transloco }}</span>
    }
    @if (admin()) {
      <button
        type="button"
        class="text-muted-foreground hover:text-foreground ml-auto"
        (click)="toggle()"
        data-testid="review-visibility"
      >
        {{ (current() === 'members' ? 'thread.makePublic' : 'thread.makeMembersOnly') | transloco }}
      </button>
    }
  `,
})
export class ReviewVisibility {
  readonly ratingId = input.required<number>();
  readonly visibility = input<string | null | undefined>('public');

  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly admin = computed(() => this.auth.can('admin'));
  protected readonly current = linkedSignal(() => this.visibility() ?? 'public');

  protected async toggle(): Promise<void> {
    const visibility = this.current() === 'members' ? 'public' : 'members';
    await this.api.invoke(setRatingVisibility, {
      id: this.ratingId(),
      body: { visibility },
    });
    this.current.set(visibility);
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideEyeOff } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import type { PersonSeason, UserRef } from '../../core/api/models';
import { Language } from '../../core/i18n/i18n';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import { Reactions } from '../../shared/thread/reactions';
import { ReviewVisibility } from '../../shared/thread/review-visibility';
import { Thread } from '../../shared/thread/thread';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';

/**
 * Someone's review of one season, hidden until you finished that season (tap to read anyway),
 * with its own thread (`?on={u}&season={n}`).
 */
@Component({
  selector: 'app-season-review',
  imports: [NgIcon, TranslocoDirective, ShortDatePipe, Thread, Reactions, ReviewVisibility],
  providers: [provideIcons({ lucideEyeOff })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'series.show'" class="text-sm" data-testid="season-review-item">
      @if (!threadOnly()) {
        <div class="flex items-center gap-2">
          <span class="label">{{ t('seasonShort', { n: season().n }) }}</span>
          @if (season().s; as s) {
            <b class="num" [style.color]="color(s)">{{ format(s) }}</b>
          }
          <span class="text-muted-foreground ml-auto text-xs">{{
            season().at | shortDate: language.current()
          }}</span>
        </div>
        @if (season().review; as review) {
          @if (hidden()) {
            <button
              type="button"
              class="text-muted-foreground mt-1 inline-flex items-center gap-1.5 text-xs"
              (click)="revealed.set(true)"
            >
              <ng-icon name="lucideEyeOff" size="12" /> {{ t('seasonGated', { n: season().n }) }}
            </button>
          } @else {
            <p class="mt-1 whitespace-pre-line">{{ review }}</p>
          }
        }
      }
      @if (!threadOnly()) {
        <div class="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
          <app-reactions
            target="ratings"
            [targetId]="season().ratingId"
            [reactions]="season().reactions"
            [readOnly]="readOnly()"
          />
          @if (season().review) {
            <app-review-visibility
              [ratingId]="season().ratingId"
              [visibility]="season().visibility"
            />
          }
        </div>
      }
      @if (season().review || season().replies) {
        <app-thread
          class="mt-1.5 border-l-2 pl-3"
          [titleId]="showId()"
          [group]="group()"
          [onUser]="user().id"
          [season]="season().n"
          [canWrite]="!readOnly()"
          [collapsed]="true"
          [count]="season().replies"
          [placeholder]="t('replySeason', { n: season().n })"
        />
      }
    </div>
  `,
})
export class SeasonReview {
  readonly showId = input.required<number>();
  readonly group = input.required<string>();
  readonly user = input.required<UserRef>();
  readonly season = input.required<PersonSeason>();
  /** You haven't finished this season (and it isn't your own review). */
  readonly gated = input(false);
  /** Only the replies (the season page shows the review itself). */
  readonly threadOnly = input(false);
  /** A public group's page: read, no reacting or replying. */
  readonly readOnly = input(false);

  protected readonly language = inject(Language);
  protected readonly revealed = signal(false);
  protected readonly hidden = computed(() => this.gated() && !this.revealed());

  protected format(s: number): string {
    return formatScore(s);
  }

  protected color(s: number): string | null {
    return scoreColor(s);
  }
}

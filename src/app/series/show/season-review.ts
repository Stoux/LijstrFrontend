import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideEyeOff, lucideMessageCircle } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import type { PersonSeason, UserRef } from '../../core/api/models';
import { Language } from '../../core/i18n/i18n';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { SeriesApi } from '../data/series-api';
import type { ShowComment } from '../data/series-models';

/**
 * Someone's review of one season, hidden until you finished that season (tap to read anyway),
 * with its own thread (`?on={u}&season={n}`).
 */
@Component({
  selector: 'app-season-review',
  imports: [NgIcon, TranslocoDirective, ShortDatePipe],
  providers: [provideIcons({ lucideEyeOff, lucideMessageCircle })],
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
      @if (replies() || open()) {
        <div class="mt-1.5 space-y-1.5 border-l-2 pl-3">
          @if (!open()) {
            <button
              type="button"
              class="text-muted-foreground hover:text-foreground text-xs"
              (click)="openThread()"
            >
              {{ replies() === 1 ? t('oneReply') : t('replies', { n: replies() }) }}
            </button>
          } @else {
            @for (c of comments(); track c.id) {
              <div>
                <b>{{ c.author.displayName.split(' ')[0] }}</b>
                <span class="text-muted-foreground text-xs">
                  {{ c.createdAt | shortDate: language.current() }}</span
                >
                <div class="whitespace-pre-line">{{ c.bodyMd }}</div>
              </div>
            }
            <form
              class="flex gap-2"
              (submit)="$event.preventDefault(); reply(box.value); box.value = ''"
            >
              <input
                #box
                class="input py-1.5! text-sm"
                [attr.aria-label]="t('replySeason', { n: season().n })"
                [placeholder]="t('replyTo', { name: user().displayName.split(' ')[0] })"
              />
              <button type="submit" class="chip">↵</button>
            </form>
          }
        </div>
      } @else if (season().review) {
        <button
          type="button"
          class="text-muted-foreground hover:text-foreground mt-1 inline-flex items-center gap-1 text-xs"
          (click)="openThread()"
        >
          <ng-icon name="lucideMessageCircle" size="12" /> {{ t('reply') }}
        </button>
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

  private readonly api = inject(SeriesApi);
  protected readonly language = inject(Language);
  protected readonly revealed = signal(false);
  protected readonly open = signal(false);
  protected readonly comments = signal<ShowComment[]>([]);
  protected readonly replies = linkedSignal(() => this.season().replies);
  protected readonly hidden = computed(() => this.gated() && !this.revealed());

  protected format(s: number): string {
    return formatScore(s);
  }

  protected color(s: number): string | null {
    return scoreColor(s);
  }

  protected async openThread(): Promise<void> {
    this.open.set(true);
    if (this.replies()) {
      this.comments.set(
        await this.api.comments(this.showId(), this.group(), this.user().id, this.season().n),
      );
    }
  }

  protected async reply(text: string): Promise<void> {
    const body = text.trim();
    if (!body) return;
    const c = await this.api.postComment(this.showId(), {
      bodyMd: body,
      onUser: this.user().id,
      season: this.season().n,
    });
    this.comments.update((list) => [...list, c]);
    this.replies.update((n) => n + 1);
  }
}

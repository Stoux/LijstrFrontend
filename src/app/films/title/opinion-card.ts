import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { setRatingVisibility } from '../../core/api/fn/titles/set-rating-visibility';
import type { PersonOpinion } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { Reactions } from '../../shared/thread/reactions';
import { Language } from '../../core/i18n/i18n';
import { delta } from '../../shared/calc/scores';
import { Avatar } from '../../shared/ui/avatar';
import { RelativeTimePipe } from '../../shared/ui/relative-time.pipe';
import { ScoreBadge, ScoreDelta } from '../../shared/ui/score-badge';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { Thread } from '../../shared/thread/thread';

/** Longer than this gets "Lees verder" (six lines at the card's width, roughly). */
const LONG_REVIEW = 420;

/** The state of someone without a score, as a key under films.state. */
export function stateKey(o: { a: string; w: boolean; s?: number | null }): string {
  if (o.s != null) return 'scored';
  if (o.a === 'yes') return 'seen';
  if (o.a === 'no') return o.w ? 'want' : 'notSeen';
  if (o.a === 'unsure') return 'unsure';
  return o.w ? 'want' : 'none';
}

/**
 * One person's entry on a title: score and review as a full card, or a slim line without a
 * review. Replies hang under it either way, so a bare "niet gezien" can start a conversation too.
 */
@Component({
  selector: 'app-opinion-card',
  imports: [
    TranslocoDirective,
    Avatar,
    RelativeTimePipe,
    ShortDatePipe,
    ScoreBadge,
    ScoreDelta,
    Thread,
    Reactions,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', '[attr.id]': "'op-' + opinion().user.id" },
  template: `
    <article
      *transloco="let t; prefix: 'films'"
      class="bg-card rounded-card border border-l-4"
      [class.p-4]="!!opinion().review"
      [class.px-4]="!opinion().review"
      [class.py-2.5]="!opinion().review"
      [style.border-left-color]="opinion().review ? 'var(--primary)' : 'var(--line)'"
      data-testid="opinion-card"
    >
      <div class="flex items-center gap-2">
        <app-avatar
          [initials]="opinion().user.initials"
          [seed]="opinion().user.id"
          [color]="opinion().user.color"
          [size]="opinion().review ? 26 : 22"
        />
        <b class="text-sm">{{ opinion().user.displayName }}</b>
        <span class="text-muted-foreground truncate text-xs">
          @if (state() !== 'scored') {
            {{ t('state.' + state()) }}
          }
          @if (opinion().at; as at) {
            @if (state() !== 'scored') {
              ·
            }
            {{ at | relativeTime: lang() }}
          }
        </span>
        <span class="ml-auto flex items-center gap-2">
          @if (!opinion().review && !open()) {
            <button
              type="button"
              class="text-muted-foreground hover:text-foreground text-xs"
              (click)="open.set(true)"
            >
              {{ repliesLabel(t) }}
            </button>
          }
          @let d = diff();
          @if (d !== null) {
            <app-score-delta [value]="d" />
          }
          @if (opinion().s; as s) {
            <app-score-badge [score]="s" />
          }
        </span>
      </div>

      @if (opinion().review; as review) {
        @if (opinion().spoiler && !revealed()) {
          <button
            type="button"
            class="text-muted-foreground mt-2 w-full rounded-ui border border-dashed p-3 text-sm"
            (click)="revealed.set(true)"
          >
            {{ t('detail.spoiler') }}
          </button>
        } @else {
          <p
            class="mt-2 text-[15px] leading-relaxed whitespace-pre-line"
            [class.line-clamp-6]="long() && !expanded()"
          >
            {{ review }}
          </p>
          @if (long()) {
            <button
              type="button"
              class="text-primary mt-1 text-sm"
              (click)="expanded.set(!expanded())"
            >
              {{ expanded() ? t('detail.less') : t('detail.more') }}
            </button>
          }
        }
        @if (opinion().ratingId; as ratingId) {
          <div class="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <app-reactions
              target="ratings"
              [targetId]="ratingId"
              [reactions]="opinion().reactions"
            />
            @if (opinion().editedAt) {
              <span class="text-muted-foreground">{{ 'thread.edited' | transloco }}</span>
            }
            @if (visibility() === 'members') {
              <span class="text-muted-foreground">· {{ 'thread.membersOnlyTag' | transloco }}</span>
            }
            @if (admin() && opinion().review) {
              <button
                type="button"
                class="text-muted-foreground hover:text-foreground ml-auto"
                (click)="toggleVisibility(ratingId)"
                data-testid="review-visibility"
              >
                {{
                  (visibility() === 'members' ? 'thread.makePublic' : 'thread.makeMembersOnly')
                    | transloco
                }}
              </button>
            }
          </div>
        }
        @if (!open()) {
          <button
            type="button"
            class="text-muted-foreground hover:text-foreground mt-3 text-xs"
            (click)="open.set(true)"
          >
            {{ repliesLabel(t) }}
          </button>
        }
      }

      @if (open()) {
        <app-thread
          class="mt-3"
          [titleId]="titleId()"
          [group]="group()"
          [onUser]="opinion().user.id"
          [canWrite]="canWrite()"
        />
      }
    </article>

    @if (opinion().earlier.length) {
      <div *transloco="let t; prefix: 'films.detail'" class="mt-1 text-center">
        <button
          type="button"
          class="text-muted-foreground hover:text-foreground text-[11px]"
          (click)="showEarlier.set(!showEarlier())"
        >
          {{ t('earlier', { n: opinion().earlier.length }) }}
        </button>
        @if (showEarlier()) {
          <div class="mt-2 space-y-2 text-left">
            @for (v of opinion().earlier; track v.id) {
              <div class="bg-secondary mx-2 rounded-card px-4 py-2.5">
                <div class="text-muted-foreground flex items-center gap-2 text-xs">
                  {{ t('earlierRating') }} · {{ v.at | shortDate: lang() }}
                  @if (v.s; as s) {
                    <app-score-badge class="ml-auto" [score]="s" [solid]="false" />
                  }
                </div>
                @if (v.review) {
                  <p class="mt-1 text-sm whitespace-pre-line">{{ v.review }}</p>
                }
              </div>
            }
          </div>
        }
      </div>
    }
  `,
})
export class OpinionCard {
  readonly opinion = input.required<PersonOpinion>();
  readonly mine = input<number | null>(null);
  readonly titleId = input.required<number>();
  readonly group = input.required<string>();
  readonly canWrite = input(true);

  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly lang = inject(Language).current;
  protected readonly admin = computed(() => this.auth.can('admin'));
  /** Flipped here by an admin; the page's data catches up on its next load. */
  protected readonly visibility = linkedSignal(() => this.opinion().visibility ?? 'public');

  protected async toggleVisibility(ratingId: number): Promise<void> {
    const visibility = this.visibility() === 'members' ? 'public' : 'members';
    await this.api.invoke(setRatingVisibility, { id: ratingId, body: { visibility } });
    this.visibility.set(visibility);
  }
  protected readonly open = signal(false);
  protected readonly expanded = signal(false);
  protected readonly revealed = signal(false);
  protected readonly showEarlier = signal(false);

  protected readonly state = computed(() => stateKey(this.opinion()));
  protected readonly diff = computed(() => delta(this.opinion().s, this.mine()));
  /** M5 adds these to `PersonOpinion`; optional until the spec has them. */
  protected readonly long = computed(() => (this.opinion().review?.length ?? 0) > LONG_REVIEW);

  protected repliesLabel(t: (key: string, params?: object) => string): string {
    const n = this.opinion().replies;
    return n === 0
      ? t('detail.reply')
      : n === 1
        ? t('detail.replies1')
        : t('detail.replies', { n });
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideEyeOff } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { Language } from '../../core/i18n/i18n';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import { Reactions } from '../../shared/thread/reactions';
import { Thread } from '../../shared/thread/thread';
import { deltaText, epCode, progressLine } from '../calc/series-display';
import type { Ep } from '../data/series-models';
import { SeasonReview } from './season-review';
import { ReviewVisibility } from '../../shared/thread/review-visibility';
import type { PersonView } from './show-view';

const LONG = 420;

/**
 * One person on Meningen: where they are, their series score and review (hidden while they're
 * further than you) with reactions and the thread on it, then their season reviews with their
 * own threads.
 */
@Component({
  selector: 'app-show-person-card',
  imports: [NgIcon, TranslocoDirective, SeasonReview, Reactions, ReviewVisibility, Thread],
  providers: [provideIcons({ lucideCheck, lucideEyeOff })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article
      *transloco="let t; prefix: 'series.show'"
      class="card border-l-4"
      [class]="person().review ? 'p-4' : 'px-4 py-2.5'"
      [class.ring-2]="flash()"
      [class.ring-primary]="flash()"
      [style.border-left-color]="person().review ? 'var(--primary)' : 'var(--line)'"
      [style.background]="
        person().isMe ? 'color-mix(in oklab, var(--primary) 6%, var(--surface))' : null
      "
      [attr.id]="'rv-' + person().user.id"
      data-testid="person-card"
    >
      <div class="flex items-center gap-2">
        <span class="fl-avatar size-[22px]! text-[9px]!" [style.background]="person().color">{{
          person().user.initials
        }}</span>
        <b class="text-sm">{{ person().isMe ? t('you') : person().user.displayName }}</b>
        <span
          class="truncate text-xs"
          [class.text-bad]="line().key === 'stoppedAt'"
          [class.text-muted-foreground]="line().key !== 'stoppedAt'"
          >{{ t('progress.' + line().key, { at: lineText() })
          }}{{ person().s !== null && !person().sx ? ' · ' + t('calculated') : '' }}</span
        >
        <span class="ml-auto flex items-center gap-2">
          @if (person().isMe && next(); as n) {
            <button type="button" class="chip" (click)="checkin.emit(n)">
              <ng-icon name="lucideCheck" size="12" /> {{ code(n) }}
            </button>
          }
          @if (person().delta !== null) {
            <span
              class="num text-[11px] font-semibold"
              [style.color]="(person().delta ?? 0) >= 0 ? 'var(--good)' : 'var(--bad)'"
              >{{ deltaOf(person().delta ?? 0) }}</span
            >
          }
          <b class="num min-w-8 text-right" [style.color]="color()">{{ score() }}</b>
        </span>
      </div>

      @if (person().review; as review) {
        @if (person().gated && !revealed()) {
          <div class="mt-2">
            <button
              type="button"
              class="block text-left text-[15px] blur-[5px] select-none"
              [attr.aria-label]="t('reveal')"
              (click)="revealed.set(true)"
            >
              {{ review }}
            </button>
            <div class="text-muted-foreground mt-1 flex items-center gap-1 text-xs">
              <ng-icon name="lucideEyeOff" size="12" />
              {{
                person().spoiler && !mineStarted()
                  ? t('spoilerFlag', { name: firstName() })
                  : t('writtenAt', { at: lastText() })
              }}
            </div>
          </div>
        } @else {
          <p
            class="mt-2 text-[15px] leading-relaxed whitespace-pre-line"
            [class.line-clamp-6]="long() && !expanded()"
            data-testid="review-text"
          >
            {{ review }}
          </p>
          @if (long()) {
            <button type="button" class="link mt-1 text-sm" (click)="expanded.set(!expanded())">
              {{ expanded() ? t('less') : t('more') }}
            </button>
          }
        }
      }

      @if (person().ratingId; as ratingId) {
        <div class="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <app-reactions
            target="ratings"
            [targetId]="ratingId"
            [reactions]="person().reactions"
            [readOnly]="readOnly()"
          />
          @if (person().review) {
            <app-review-visibility [ratingId]="ratingId" [visibility]="person().visibility" />
          }
        </div>
      }
      <app-thread
        class="mt-2.5 border-l-2 pl-3"
        [titleId]="showId()"
        [group]="group()"
        [onUser]="person().user.id"
        [canWrite]="!readOnly()"
        [collapsed]="true"
        [count]="person().replies"
        [placeholder]="t('replyTo', { name: person().isMe ? t('yourself') : firstName() })"
      />

      @if (person().seasons.length) {
        <div class="mt-3 space-y-2.5 border-t pt-2.5" data-testid="person-seasons">
          @for (x of person().seasons; track x.season.n) {
            <app-season-review
              [showId]="showId()"
              [group]="group()"
              [user]="person().user"
              [season]="x.season"
              [gated]="x.gated"
              [readOnly]="readOnly()"
            />
          }
        </div>
      }
    </article>
  `,
})
export class ShowPersonCard {
  readonly person = input.required<PersonView>();
  readonly showId = input.required<number>();
  readonly group = input.required<string>();
  /** Your next episode, for the check-in button on your own card. */
  readonly next = input<Ep | null>(null);
  readonly mineStarted = input(false);
  readonly flash = input(false);
  /** A public group's page: read, no reacting or replying. */
  readonly readOnly = input(false);
  readonly checkin = output<Ep>();

  protected readonly language = inject(Language);

  protected readonly revealed = signal(false);
  protected readonly expanded = signal(false);

  protected readonly line = computed(() => progressLine(this.person().p));
  protected readonly lineText = computed(() => {
    const l = this.line();
    return 'text' in l ? l.text : '';
  });
  protected readonly lastText = computed(() => epCode(this.person().p.last));
  protected readonly firstName = computed(() => this.person().user.displayName.split(' ')[0]);
  protected readonly long = computed(() => {
    const r = this.person().review ?? '';
    return r.length > LONG || r.split('\n').length > 5;
  });
  protected readonly score = computed(() => formatScore(this.person().s));
  protected readonly color = computed(() => scoreColor(this.person().s) ?? 'var(--faint)');

  protected code(ep: Ep): string {
    return epCode(ep);
  }

  protected deltaOf(d: number): string {
    return deltaText(d);
  }
}

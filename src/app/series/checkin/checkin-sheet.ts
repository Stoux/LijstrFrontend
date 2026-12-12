import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucidePlus, lucideX } from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Notifier } from '../../core/notify/notifier';
import { TMDB } from '../../films/list/cells';
import { formatScore } from '../../shared/calc/scores';
import { ScoreInput } from '../../shared/ui/score-input';
import { epCode } from '../calc/series-display';
import { FIXED_REACTIONS } from '../calc/series-scores';
import { SeriesApi } from '../data/series-api';
import { Checkin } from './checkin';

type Step = 'ep' | 'season' | 'show';

/**
 * The check-in sheet (assets/ci.js): "✓ S9E21 gezien · net nu · Ongedaan", then 👍 Goed / 👎
 * Matig, the fixed reaction row + "+", "+ Opmerking", Klaar. A finale continues in the same
 * sheet ("Seizoen 9 uitgekeken"), the series end after it. No auto-close.
 */
@Component({
  selector: 'app-checkin-sheet',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports, ScoreInput],
  providers: [provideIcons({ lucideCheck, lucidePlus, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'checkin.current() && close()' },
  template: `
    @if (checkin.current(); as c) {
      <ng-container *transloco="let t; prefix: 'series.checkin'">
        <button
          type="button"
          tabindex="-1"
          class="fixed inset-0 z-[60] cursor-default bg-black/60"
          [attr.aria-label]="t('close')"
          (click)="close()"
        ></button>
        <div
          class="bg-surface fixed inset-x-0 bottom-0 z-[61] max-h-[90dvh] overflow-auto rounded-t-card border p-5 pb-8 lg:inset-x-auto lg:bottom-8 lg:left-1/2 lg:w-[460px] lg:-translate-x-1/2 lg:rounded-card"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="t('title', { code: code() })"
          data-testid="checkin-sheet"
        >
          <div class="bg-line mx-auto mb-3 h-1 w-10 rounded-full lg:hidden"></div>
          <div class="flex items-start gap-3">
            @if (c.show.poster; as p) {
              <img
                class="h-[3.25rem] w-9 shrink-0 rounded object-cover"
                [src]="tmdb + 'w92' + p"
                alt=""
              />
            }
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 text-xs">
                <ng-icon name="lucideCheck" size="13" class="text-good" />
                <b>{{ t(c.run ? 'seenRewatch' : 'seen', { code: code() }) }}</b>
                <span class="text-muted-foreground">· {{ t('justNow') }}</span>
                <button
                  type="button"
                  class="text-muted-foreground ml-1 text-xs underline"
                  (click)="undo()"
                >
                  {{ t('undo') }}
                </button>
              </div>
              <div class="mt-0.5 truncate font-semibold">
                {{ c.show.title }}{{ c.ep.name ? ' · ' + c.ep.name : '' }}
              </div>
            </div>
            <button
              type="button"
              class="text-muted-foreground"
              [attr.aria-label]="t('close')"
              (click)="close()"
            >
              <ng-icon name="lucideX" size="20" />
            </button>
          </div>

          @if (step() === 'ep') {
            <h2 class="h-display mt-4 text-2xl">{{ t('how') }}</h2>
            <div class="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                class="flex items-center justify-center gap-2 rounded-ui border-2 py-3 text-sm font-semibold"
                [style.border-color]="thumb() === 1 ? 'var(--good)' : 'transparent'"
                [style.background]="
                  thumb() === 1
                    ? 'color-mix(in oklab, var(--good) 16%, transparent)'
                    : 'var(--surface-2)'
                "
                [attr.aria-pressed]="thumb() === 1"
                (click)="thumb.set(thumb() === 1 ? null : 1)"
              >
                <span class="text-2xl">👍</span> {{ t('good') }}
              </button>
              <button
                type="button"
                class="flex items-center justify-center gap-2 rounded-ui border-2 py-3 text-sm font-semibold"
                [style.border-color]="thumb() === -1 ? 'var(--bad)' : 'transparent'"
                [style.background]="
                  thumb() === -1
                    ? 'color-mix(in oklab, var(--bad) 16%, transparent)'
                    : 'var(--surface-2)'
                "
                [attr.aria-pressed]="thumb() === -1"
                (click)="thumb.set(thumb() === -1 ? null : -1)"
              >
                <span class="text-2xl">👎</span> {{ t('meh') }}
              </button>
            </div>
            <div class="mt-3 flex items-center gap-1.5">
              @for (r of reactions; track r) {
                <button
                  type="button"
                  class="grid aspect-square max-w-12 flex-1 place-items-center rounded-full border-2 text-2xl"
                  [style.border-color]="reaction() === r ? 'var(--primary)' : 'transparent'"
                  [style.background]="
                    reaction() === r
                      ? 'color-mix(in oklab, var(--primary) 16%, transparent)'
                      : 'var(--surface-2)'
                  "
                  [attr.aria-pressed]="reaction() === r"
                  (click)="reaction.set(reaction() === r ? null : r)"
                >
                  {{ r }}
                </button>
              }
              <input
                class="bg-secondary aspect-square max-w-12 min-w-0 flex-1 rounded-full border-2 border-transparent text-center text-2xl"
                maxlength="8"
                placeholder="+"
                [attr.aria-label]="t('moreEmoji')"
                [value]="free() ? reaction() : ''"
                (change)="pickFree($any($event.target).value)"
              />
            </div>
            @if (scoreOpen()) {
              <app-score-input
                class="mt-4"
                mode="quick"
                [label]="t('scoreLabel', { code: code() })"
                [(value)]="epScore"
              />
            }
            @if (!scoreOpen() || !noteOpen()) {
              <div class="mt-3 flex gap-2">
                @if (!scoreOpen()) {
                  <button type="button" class="chip py-1.5!" (click)="scoreOpen.set(true)">
                    <ng-icon name="lucidePlus" size="12" /> {{ t('score') }}
                  </button>
                }
                @if (!noteOpen()) {
                  <button type="button" class="chip py-1.5!" (click)="noteOpen.set(true)">
                    <ng-icon name="lucidePlus" size="12" /> {{ t('note') }}
                  </button>
                }
              </div>
            }
            @if (noteOpen()) {
              <div class="mt-4">
                <textarea
                  rows="3"
                  class="input resize-none"
                  [placeholder]="t('notePlaceholder')"
                  [attr.aria-label]="t('note')"
                  [value]="comment()"
                  (input)="comment.set($any($event.target).value)"
                ></textarea>
                <label class="text-muted-foreground mt-2 flex items-center gap-2 text-xs">
                  <input type="checkbox" [checked]="spoiler()" (change)="spoiler.set(!spoiler())" />
                  {{ t('spoiler') }}
                </label>
              </div>
            }
            <button
              hlmBtn
              type="button"
              class="mt-5 w-full"
              [disabled]="saving()"
              (click)="epDone()"
              data-testid="checkin-done"
            >
              {{ queue().length ? t('next') : t('done') }}{{ summary() ? ' · ' + summary() : '' }}
            </button>
            <div class="text-muted-foreground mt-2 text-center text-[11px]">
              @if (c.result.finale; as f) {
                {{
                  c.result.seriesEnd ? t('lastOfShow', { n: f.n }) : t('lastOfSeason', { n: f.n })
                }}
              } @else if (c.result.upNext; as next) {
                {{ t('upNext', { code: epCodeOf(next) }) }}
              }
            </div>
          } @else {
            <div class="mt-4 text-2xl">{{ step() === 'season' ? '🏁' : '🎬' }}</div>
            <h2 class="h-display text-2xl" data-testid="checkin-finale">
              {{
                step() === 'season'
                  ? t('seasonDone', { n: c.result.finale?.n })
                  : t('showDone', { title: c.show.title })
              }}
            </h2>
            <p class="text-muted-foreground mt-1 text-sm">
              {{ step() === 'season' ? t('seasonAsk') : t('showAsk') }}
              @if (step() === 'season' && c.result.finale?.calculated; as calc) {
                {{ t('calculated', { s: format(calc) }) }}
              }
            </p>
            <app-score-input
              class="mt-4"
              mode="quick"
              [label]="step() === 'season' ? t('seasonAsk') : t('showAsk')"
              [(value)]="finaleScore"
            />
            <a
              class="link mt-3 inline-block text-sm"
              [routerLink]="
                step() === 'season'
                  ? ['/series', c.show.id, 'seizoen', c.result.finale?.n]
                  : ['/series', c.show.id]
              "
              (click)="close()"
              >{{ t('rateOnPage') }}</a
            >
            <button
              hlmBtn
              type="button"
              class="mt-5 w-full"
              [disabled]="saving()"
              (click)="rateNext()"
              data-testid="checkin-finale-done"
            >
              {{ remaining().length > 1 ? t('nextShow') : t('done') }}
            </button>
          }
        </div>
      </ng-container>
    }
  `,
})
export class CheckinSheet {
  protected readonly checkin = inject(Checkin);
  private readonly api = inject(SeriesApi);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly tmdb = TMDB;
  protected readonly reactions = FIXED_REACTIONS;

  protected readonly step = signal<Step>('ep');
  protected readonly thumb = signal<1 | -1 | null>(null);
  protected readonly reaction = signal<string | null>(null);
  protected readonly comment = signal('');
  protected readonly spoiler = signal(false);
  protected readonly noteOpen = signal(false);
  protected readonly scoreOpen = signal(false);
  protected readonly epScore = signal<number | null>(null);
  protected readonly finaleScore = signal<number | null>(null);
  protected readonly saving = signal(false);

  protected readonly code = computed(() => epCode(this.checkin.current()?.ep));
  /** What comes after this episode in the same sheet. */
  protected readonly queue = computed<Step[]>(() => {
    const r = this.checkin.current()?.result;
    if (!r) return [];
    return [...(r.finale ? ['season' as const] : []), ...(r.seriesEnd ? ['show' as const] : [])];
  });
  protected readonly remaining = signal<Step[]>([]);
  protected readonly free = computed(() => {
    const r = this.reaction();
    return !!r && !(FIXED_REACTIONS as readonly string[]).includes(r);
  });
  protected readonly summary = computed(() =>
    [
      this.epScore() === null ? '' : formatScore(this.epScore()),
      this.thumb() === 1 ? '👍' : this.thumb() === -1 ? '👎' : '',
      this.reaction() ?? '',
      this.comment().trim() ? '💬' : '',
    ]
      .filter(Boolean)
      .join(' · '),
  );

  constructor() {
    // a new check-in starts clean
    effect(() => {
      this.checkin.current();
      this.step.set('ep');
      this.thumb.set(null);
      this.reaction.set(null);
      this.comment.set('');
      this.spoiler.set(false);
      this.noteOpen.set(false);
      this.scoreOpen.set(false);
      this.epScore.set(null);
      this.finaleScore.set(null);
    });
  }

  protected epCodeOf(ep: { s: number; e: number }): string {
    return epCode(ep);
  }

  protected format(s: number): string {
    return formatScore(s);
  }

  protected pickFree(value: string): void {
    const v = value.trim();
    this.reaction.set(v || null);
  }

  protected close(): void {
    this.checkin.close();
  }

  protected undo(): void {
    const code = this.code();
    void this.checkin
      .undo()
      .then(() =>
        this.notifier.success(this.transloco.translate('series.checkin.undone', { code })),
      );
  }

  protected async epDone(): Promise<void> {
    const c = this.checkin.current();
    if (!c) return;
    this.saving.set(true);
    try {
      const writes: Promise<unknown>[] = [];
      const t = this.thumb();
      const s = this.epScore();
      if (t !== null || s !== null) {
        writes.push(
          this.api.episodeOpinion(c.ep.id, {
            ...(t === null ? {} : { t }),
            ...(s === null ? {} : { s }),
          }),
        );
      }
      const reaction = this.reaction();
      if (reaction) {
        writes.push(this.api.reaction(c.ep.id, reaction, true));
      }
      const text = this.comment().trim();
      if (text) {
        writes.push(
          this.api.postEpisodeComment(c.show.id, c.ep.id, {
            bodyMd: text,
            spoiler: this.spoiler(),
          }),
        );
      }
      await Promise.all(writes);
    } finally {
      this.saving.set(false);
    }
    const queue = this.queue();
    if (queue.length) {
      this.remaining.set(queue);
      this.step.set(queue[0]);
    } else {
      this.finish();
    }
  }

  /** Saves the season / series score when you gave one (a new version, never over a review). */
  protected async rateNext(): Promise<void> {
    const c = this.checkin.current();
    const s = this.finaleScore();
    if (c && s !== null) {
      this.saving.set(true);
      try {
        await this.api.log(c.show.id, {
          mode: 'new',
          rating: { s },
          season: this.step() === 'season' ? c.result.finale?.n : null,
        });
      } finally {
        this.saving.set(false);
      }
    }
    const rest = this.remaining().slice(1);
    this.remaining.set(rest);
    this.finaleScore.set(null);
    if (rest.length) {
      this.step.set(rest[0]);
    } else {
      this.finish();
    }
  }

  private finish(): void {
    const code = this.code();
    const summary = this.summary();
    this.checkin.close();
    this.notifier.success(
      this.transloco.translate('series.checkin.saved', { code }) + (summary ? ` · ${summary}` : ''),
    );
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft } from '@ng-icons/lucide';
import { TranslocoDirective, translateObjectSignal } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import type { Answers } from '../../core/api/models';
import { Avatar, initialsOf } from '../../shared/ui/avatar';
import { DEFAULT_ANSWERS, GENRES, toggle } from '../data/night-calc';
import { NightSession } from '../data/night-session';

type Question = 'seen' | 'genres' | 'noGenres' | 'length' | 'where';

const QUESTIONS: Question[] = ['seen', 'genres', 'noGenres', 'length', 'where'];
const SINGLE: Partial<Record<Question, readonly string[]>> = {
  seen: ['new', 'good', 'any'],
  length: ['short', 'normal', 'long'],
  where: ['now', 'any'],
};

/** The quick questions, one at a time; the strictest answer wins, shown live underneath. */
@Component({
  selector: 'app-night-questions',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports, Avatar],
  providers: [provideIcons({ lucideChevronLeft })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      *transloco="let t; prefix: 'movienight.q'"
      class="mx-auto max-w-xl"
      data-testid="night-questions"
    >
      <div class="text-muted-foreground flex items-center justify-between text-xs">
        <span>{{ t('count', { i: index() + 1, n: questions.length }) }}</span>
        <span class="flex items-center gap-1">
          {{ t('done') }}
          @for (m of session.members(); track m.id) {
            <app-avatar
              [class]="m.answered ? '' : 'opacity-30 grayscale'"
              [initials]="initials(m.name)"
              [seed]="m.userId ?? m.id + 1000"
              [size]="18"
              [name]="m.name"
            />
          }
        </span>
      </div>

      @if (sent()) {
        <div class="card mt-6 p-5 text-center">
          @if (session.isHost()) {
            <button hlmBtn class="w-full" type="button" [disabled]="busy()" (click)="start()">
              {{ t('swipe') }}
            </button>
          } @else {
            <p class="text-muted-foreground text-sm" data-testid="night-wait">
              {{ t('waitHost') }}
            </p>
          }
        </div>
      } @else {
        @let q = question();
        <h2 class="h-display mt-3 text-3xl">{{ t(q + '.t') }}</h2>
        @if (q !== 'where') {
          <p class="text-muted-foreground text-sm">{{ t(q + '.s') }}</p>
        }
        <div
          class="mt-5 grid gap-2"
          [class]="options() ? '' : 'grid-cols-2 sm:grid-cols-3'"
          role="group"
          [attr.aria-label]="t(q + '.t')"
        >
          @if (options(); as opts) {
            @for (o of opts; track o) {
              <button
                type="button"
                class="rounded-ui border px-4 py-3 text-left transition"
                [class]="
                  isPicked(o)
                    ? 'border-primary bg-primary/15 ring-primary ring-1'
                    : 'hover:bg-surface-2'
                "
                [attr.aria-pressed]="isPicked(o)"
                (click)="pick(o)"
              >
                <div class="text-sm font-semibold">{{ t(q + '.' + o) }}</div>
                @if (!(q === 'seen' && o === 'any')) {
                  <div class="text-muted-foreground text-xs">{{ t(q + '.' + o + 'Sub') }}</div>
                }
              </button>
            }
          } @else {
            @for (g of genres; track g) {
              <button
                type="button"
                class="rounded-ui border px-4 py-3 text-left text-sm font-semibold transition"
                [class]="
                  isGenre(g)
                    ? 'border-primary bg-primary/15 ring-primary ring-1'
                    : 'hover:bg-surface-2'
                "
                [attr.aria-pressed]="isGenre(g)"
                (click)="pickGenre(g)"
              >
                {{ genreName(g) }}
              </button>
            }
          }
        </div>
        <div class="mt-6 grid grid-cols-[auto_1fr] gap-2">
          <button
            hlmBtn
            variant="secondary"
            type="button"
            [disabled]="index() === 0"
            [attr.aria-label]="t('prev')"
            (click)="index.set(index() - 1)"
          >
            <ng-icon name="lucideChevronLeft" size="16" />
          </button>
          <button hlmBtn type="button" [disabled]="busy()" (click)="next()">
            {{ index() < questions.length - 1 ? t('next') : t('finish') }}
          </button>
        </div>
      }

      @if (session.night()?.combined; as c) {
        <div class="card mt-6 p-4 text-sm" data-testid="night-combined">
          <div class="label mb-2">{{ t('combined') }}</div>
          <ul class="text-muted-foreground space-y-1">
            <li>
              <b>{{ t('sum.seen') }}:</b> {{ t('seen.' + c.seen) }}
            </li>
            <li>
              <b>{{ t('sum.genres') }}:</b>
              {{ c.genres.length ? genreNames(c.genres) : t('sum.all') }}
            </li>
            @if (c.noGenres.length) {
              <li>
                <b>{{ t('sum.noGenres') }}:</b> {{ genreNames(c.noGenres) }}
              </li>
            }
            <li>
              <b>{{ t('sum.length') }}:</b> {{ t('length.' + c.length) }}
            </li>
            <li>
              <b>{{ t('sum.where') }}:</b> {{ t('where.' + c.where) }}
            </li>
          </ul>
        </div>
      }
    </div>
  `,
})
export class NightQuestions {
  protected readonly session = inject(NightSession);
  private readonly genreTexts = translateObjectSignal('genre');

  protected readonly questions = QUESTIONS;
  protected readonly genres = GENRES;
  protected readonly index = signal(0);
  protected readonly answers = signal<Answers>({ ...DEFAULT_ANSWERS });
  /** Sent once you went through them all (or you answered before, e.g. after a reload). */
  protected readonly sent = signal(false);
  protected readonly busy = signal(false);

  protected readonly question = computed(() => QUESTIONS[this.index()]);
  protected readonly options = computed(() => SINGLE[this.question()] ?? null);

  constructor() {
    if (this.session.self()?.answered) this.sent.set(true);
  }

  protected initials(name: string): string {
    return initialsOf(name);
  }

  protected isPicked(option: string): boolean {
    return (this.answers() as unknown as Record<string, unknown>)[this.question()] === option;
  }

  protected pick(option: string): void {
    this.answers.update((a) => ({ ...a, [this.question()]: option }));
  }

  protected isGenre(id: number): boolean {
    const q = this.question() as 'genres' | 'noGenres';
    return this.answers()[q].includes(id);
  }

  protected pickGenre(id: number): void {
    const q = this.question() as 'genres' | 'noGenres';
    this.answers.update((a) => ({ ...a, [q]: toggle(a[q], id) }));
  }

  protected genreName(id: number): string {
    return (this.genreTexts() as Record<string, string>)[id] ?? String(id);
  }

  protected genreNames(ids: readonly number[]): string {
    return ids.map((id) => this.genreName(id)).join(', ');
  }

  protected async next(): Promise<void> {
    if (this.index() < QUESTIONS.length - 1) {
      this.index.update((i) => i + 1);
      return;
    }
    this.busy.set(true);
    try {
      await this.session.answer(this.answers());
      this.sent.set(true);
    } finally {
      this.busy.set(false);
    }
  }

  protected async start(): Promise<void> {
    this.busy.set(true);
    try {
      await this.session.start();
    } finally {
      this.busy.set(false);
    }
  }
}

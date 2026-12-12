import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { FilmStore } from '../films/data/film-store';
import type { FilmRec } from '../films/data/film-records';
import { formatScore } from '../shared/calc/scores';
import { A_NONE } from '../shared/data/member-ops';
import { TitleWrites } from '../shared/titles/title-writes';
import { ScoreInput } from '../shared/ui/score-input';
import { TMDB } from '../shared/ui/tmdb';

/** Titles offered, most seen in the group first. */
const POOL = 60;

/**
 * "Rate wat je kent": the group's most seen films you haven't answered, one at a time, with the
 * log flow's score input (OPEN-QUESTIONS §29). Not seen = next, no write.
 */
@Component({
  selector: 'app-rate-step',
  imports: [TranslocoDirective, HlmButtonImports, ScoreInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section *transloco="let t; prefix: 'onboarding.rate'" data-testid="onb-rate">
      <h1 class="h-display text-4xl">{{ t('title') }}</h1>
      <p class="text-muted-foreground mt-2">{{ t('text') }}</p>
      <div class="mt-2 text-sm">
        <b class="num">{{ t('count', { n: rated() }) }}</b>
        <span class="text-muted-foreground"> · {{ t('countHint') }}</span>
      </div>

      @if (current(); as c) {
        <div class="mt-6 grid items-start gap-6 md:grid-cols-[220px_1fr]">
          <div class="flex items-center gap-4 md:block">
            @if (c.poster) {
              <img
                class="w-24 rounded-ui shadow-2xl md:w-full"
                [src]="tmdb + 'w342' + c.poster"
                alt=""
              />
            } @else {
              <div class="bg-surface-2 aspect-[2/3] w-24 rounded-ui md:w-full"></div>
            }
            <div class="md:mt-3">
              <div class="font-semibold" data-testid="onb-rate-title">{{ c.title }}</div>
              <div class="text-muted-foreground text-xs">
                {{ c.year }} · {{ t('seenBy', { n: c.groupN }) }}
              </div>
            </div>
          </div>
          <div class="card p-5">
            <div class="text-muted-foreground text-center text-sm">{{ t('question') }}</div>
            <app-score-input class="mt-3" [(value)]="score" [label]="t('question')" />
            <!-- on a phone: Opslaan full width on top, the two skips below -->
            <div class="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-3">
              <button
                hlmBtn
                variant="secondary"
                class="h-auto min-h-9 whitespace-normal"
                type="button"
                (click)="next()"
              >
                {{ t('notSeen') }}
              </button>
              <button
                hlmBtn
                variant="secondary"
                class="h-auto min-h-9 whitespace-normal"
                type="button"
                (click)="seen()"
              >
                {{ t('noScore') }}
              </button>
              <button
                hlmBtn
                class="order-first col-span-2 lg:order-none lg:col-span-1"
                type="button"
                [disabled]="score() === null"
                (click)="save()"
              >
                {{ t('save') }}
              </button>
            </div>
            @if (lastSaved(); as s) {
              <div
                class="text-muted-foreground mt-3 text-center text-xs"
                data-testid="onb-rate-saved"
              >
                {{ t('saved', s) }}
              </div>
            }
          </div>
        </div>
      } @else if (store.complete()) {
        <p class="text-muted-foreground mt-6">{{ t('empty') }}</p>
      } @else {
        <div class="skeleton mt-6 h-64" aria-busy="true"></div>
      }
    </section>
  `,
})
export class RateStep {
  protected readonly store = inject(FilmStore);
  private readonly writes = inject(TitleWrites);
  protected readonly tmdb = TMDB;

  /** How many you scored here (the parent shows it at the end). */
  readonly scoredChange = output<number>();

  protected readonly score = signal<number | null>(null);
  protected readonly rated = signal(0);
  protected readonly lastSaved = signal<{ title: string; mine: string; group: string } | null>(
    null,
  );
  private readonly index = signal(0);

  /** Fixed once the list is in, so answering doesn't reshuffle what's next. */
  private readonly pool = computed<readonly FilmRec[]>(() => {
    if (!this.store.complete()) return [];
    const slot = this.store.viewerSlot();
    return this.store
      .records()
      .filter((r) => r.groupN > 0 && (slot < 0 || (r.a[slot] === A_NONE && !r.s[slot])))
      .slice()
      .sort((a, b) => b.groupN - a.groupN)
      .slice(0, POOL);
  });
  protected readonly current = computed(() => this.pool()[this.index()] ?? null);

  protected next(): void {
    this.score.set(null);
    this.index.update((i) => i + 1);
  }

  protected seen(): void {
    const c = this.current();
    if (!c) return;
    this.lastSaved.set(null);
    void this.writes.setState(c.id, { a: 'yes' }, null);
    this.next();
  }

  protected save(): void {
    const c = this.current();
    const s = this.score();
    if (!c || s === null) return;
    void this.writes.log(c.id, { mode: 'new', rating: { s } });
    this.rated.update((n) => n + 1);
    this.scoredChange.emit(this.rated());
    this.lastSaved.set({
      title: c.title,
      mine: formatScore(s),
      group: c.groupAvg === null ? '–' : formatScore(c.groupAvg),
    });
    this.next();
  }
}

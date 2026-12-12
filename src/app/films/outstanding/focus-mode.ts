import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideBookmark,
  lucideCheck,
  lucideChevronLeft,
  lucideChevronRight,
  lucideX,
} from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import type { Answer, StateRequest } from '../../core/api/models';
import { formatScore, round1, scoreColor } from '../../shared/calc/scores';
import type { FilmRec } from '../data/film-records';
import { F_WANT } from '../data/film-records';
import { FilmStore } from '../data/film-store';
import { TitleWrites, myTitleOf, withState } from '../data/title-writes';
import { TMDB } from '../list/cells';
import type { OpenRow } from './outstanding-page';

/**
 * Eén voor één: the todo bucket full screen, one title at a time. G / N / ? / W answer, → skips,
 * ← goes back; after G the score: 1-9 (0 = 10), ← → ±.1 (shift ±1), Enter saves, Z without score.
 */
@Component({
  selector: 'app-focus-mode',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports],
  providers: [
    provideIcons({ lucideBookmark, lucideCheck, lucideChevronLeft, lucideChevronRight, lucideX }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <div
      *transloco="let t; prefix: 'films.focus'"
      class="bg-background fixed inset-0 z-[45] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      [attr.aria-label]="t('title')"
      data-testid="focus-mode"
    >
      <div class="mx-auto flex min-h-full max-w-md flex-col px-4 py-4">
        <div class="flex items-center justify-between">
          <span class="chip tabular-nums" data-testid="focus-counter">
            {{ done() ? t('doneCount', { n: answered() }) : index() + 1 + ' / ' + queue().length }}
          </span>
          <button
            hlmBtn
            size="sm"
            variant="secondary"
            type="button"
            [attr.aria-label]="t('close')"
            (click)="closed.emit()"
          >
            <ng-icon name="lucideX" size="14" />
          </button>
        </div>

        @if (current(); as rec) {
          <div class="mt-4 flex-1 text-center">
            @if (rec.poster) {
              <img
                class="mx-auto w-40 rounded-ui shadow-xl"
                [src]="tmdb + 'w342' + rec.poster"
                width="160"
                height="240"
                alt=""
              />
            } @else {
              <div class="bg-secondary mx-auto h-60 w-40 rounded-ui"></div>
            }
            <h2 class="h-display mt-4 text-3xl" data-testid="focus-title">{{ rec.title }}</h2>
            <p class="text-muted-foreground text-sm">
              {{ rec.year }}
              @if (entry()?.seenBy; as n) {
                · {{ t('seenBy', { n }) }}
              }
              @if (entry()?.groupAvg; as avg) {
                · <b [style.color]="color(avg)">{{ text(avg) }}</b>
              }
            </p>

            @if (rating()) {
              <div class="mt-6" data-testid="focus-score">
                <div class="flex items-center justify-center gap-4">
                  <button hlmBtn variant="secondary" size="sm" type="button" (click)="nudge(-0.1)">
                    −.1
                  </button>
                  <output
                    class="h-display w-32 text-7xl tabular-nums"
                    [style.color]="score() !== null ? color(score()!) : 'var(--faint)'"
                    >{{ text(score()) }}</output
                  >
                  <button hlmBtn variant="secondary" size="sm" type="button" (click)="nudge(0.1)">
                    +.1
                  </button>
                </div>
                <div class="mt-4 grid grid-cols-5 gap-1.5">
                  @for (n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; track n) {
                    <button
                      hlmBtn
                      variant="secondary"
                      size="sm"
                      type="button"
                      (click)="score.set(n)"
                    >
                      {{ n }}
                    </button>
                  }
                </div>
                <div class="mt-4 grid grid-cols-2 gap-2">
                  <button hlmBtn variant="secondary" type="button" (click)="answer('yes')">
                    {{ t('noScore') }}
                  </button>
                  <button hlmBtn type="button" [disabled]="score() === null" (click)="saveScore()">
                    {{ t('save') }}
                  </button>
                </div>
              </div>
            } @else {
              <div class="mt-6 grid grid-cols-4 gap-2">
                <button hlmBtn type="button" class="h-auto flex-col py-3" (click)="startRating()">
                  <ng-icon name="lucideCheck" size="17" /><span class="text-xs">{{
                    t('yes')
                  }}</span>
                </button>
                <button
                  hlmBtn
                  variant="secondary"
                  type="button"
                  class="h-auto flex-col py-3"
                  (click)="answer('no')"
                >
                  <ng-icon name="lucideX" size="17" /><span class="text-xs">{{ t('no') }}</span>
                </button>
                <button
                  hlmBtn
                  variant="secondary"
                  type="button"
                  class="h-auto flex-col py-3"
                  (click)="answer('unsure')"
                >
                  <b class="text-base leading-none">?</b
                  ><span class="text-xs">{{ t('unsure') }}</span>
                </button>
                <button
                  hlmBtn
                  variant="secondary"
                  type="button"
                  class="h-auto flex-col py-3"
                  [class.text-primary]="wants(rec)"
                  [attr.aria-pressed]="wants(rec)"
                  (click)="toggleWant(rec)"
                >
                  <ng-icon name="lucideBookmark" size="17" /><span class="text-xs">{{
                    t('want')
                  }}</span>
                </button>
              </div>
            }
          </div>
          <div class="mt-6 flex justify-between">
            <button
              hlmBtn
              variant="ghost"
              size="sm"
              type="button"
              [disabled]="index() === 0"
              (click)="back()"
            >
              <ng-icon name="lucideChevronLeft" size="14" /> {{ t('previous') }}
            </button>
            <button hlmBtn variant="ghost" size="sm" type="button" (click)="next()">
              {{ t('skip') }} <ng-icon name="lucideChevronRight" size="14" />
            </button>
          </div>
          <p class="text-muted-foreground mt-4 hidden text-center text-[11px] lg:block">
            {{ t('keys') }}
          </p>
        } @else {
          <div class="grid flex-1 place-items-center text-center" data-testid="focus-done">
            <div>
              <div class="text-5xl">🏁</div>
              <div class="h-display mt-3 text-3xl">{{ t('finished') }}</div>
              <p class="text-muted-foreground mt-1">{{ t('doneCount', { n: answered() }) }}</p>
              <button hlmBtn type="button" class="mt-6" (click)="closed.emit()">
                {{ t('backToList') }}
              </button>
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class FocusMode implements OnInit {
  readonly rows = input.required<readonly OpenRow[]>();
  readonly closed = output();

  private readonly store = inject(FilmStore);
  private readonly writes = inject(TitleWrites);
  protected readonly tmdb = TMDB;

  /** The queue as it was when you started: answered titles stay put, so ← still finds them. */
  protected readonly queue = signal<readonly OpenRow[]>([]);
  protected readonly index = signal(0);
  protected readonly answered = signal(0);
  protected readonly rating = signal(false);
  protected readonly score = signal<number | null>(null);

  protected readonly entry = computed(() => this.queue()[this.index()]?.entry ?? null);
  protected readonly current = computed(() => {
    const row = this.queue()[this.index()];
    // the live record, so a Wil zien toggle shows at once
    return row ? (this.store.recordById(row.rec.id) ?? row.rec) : null;
  });
  protected readonly done = computed(() => !this.current());

  ngOnInit(): void {
    this.queue.set([...this.rows()].sort((a, b) => b.entry.seenBy - a.entry.seenBy));
  }

  constructor() {
    // keep the page underneath still
    const body = document.body.style;
    const previous = body.overflow;
    body.overflow = 'hidden';
    inject(DestroyRef).onDestroy(() => (body.overflow = previous));
  }

  protected text(value: number | null | undefined): string {
    return formatScore(value);
  }

  protected color(value: number): string | null {
    return scoreColor(value);
  }

  protected wants(rec: FilmRec): boolean {
    const slot = this.store.viewerSlot();
    return slot >= 0 && (rec.f[slot] & F_WANT) !== 0;
  }

  protected startRating(): void {
    this.rating.set(true);
    this.score.set(null);
  }

  protected nudge(by: number): void {
    this.score.set(Math.min(10, Math.max(1, round1((this.score() ?? 7) + by))));
  }

  protected answer(a: Answer): void {
    this.state({ a });
    this.advance();
  }

  protected toggleWant(rec: FilmRec): void {
    this.state({ w: !this.wants(rec) });
  }

  protected saveScore(): void {
    const rec = this.current();
    const s = this.score();
    if (!rec || s === null) {
      return;
    }
    // from Openstaand: seen at some point, so an undated watch
    void this.writes.log(
      rec.id,
      { mode: 'new', rating: { s, spoiler: false }, watch: { at: null, precision: 'none' } },
      myTitleOf(rec.id, this.store.myOp(rec.id)),
    );
    this.advance();
  }

  protected next(): void {
    this.rating.set(false);
    this.index.update((i) => i + 1);
  }

  protected back(): void {
    this.rating.set(false);
    this.index.update((i) => Math.max(0, i - 1));
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
      return;
    }
    const key = event.key;
    if (key === 'Escape') {
      if (this.rating()) this.rating.set(false);
      else this.closed.emit();
      return;
    }
    const rec = this.current();
    if (!rec) return;
    if (this.rating()) {
      if (/^[0-9]$/.test(key)) this.score.set(key === '0' ? 10 : Number(key));
      else if (key === 'ArrowLeft') this.nudge(event.shiftKey ? -1 : -0.1);
      else if (key === 'ArrowRight') this.nudge(event.shiftKey ? 1 : 0.1);
      else if (key === 'Enter') this.saveScore();
      else if (key.toLowerCase() === 'z') this.answer('yes');
      else return;
    } else {
      const k = key.toLowerCase();
      if (k === 'g') this.startRating();
      else if (k === 'n') this.answer('no');
      else if (key === '?') this.answer('unsure');
      else if (k === 'w') this.toggleWant(rec);
      else if (key === 'ArrowRight') this.next();
      else if (key === 'ArrowLeft') this.back();
      else return;
    }
    event.preventDefault();
  }

  private state(body: StateRequest): void {
    const rec = this.current();
    if (!rec) return;
    const previous = myTitleOf(rec.id, this.store.myOp(rec.id));
    void this.writes.setState(rec.id, body, withState(previous, body), previous);
  }

  private advance(): void {
    this.answered.update((n) => n + 1);
    this.next();
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import type { FilmCard } from '../../core/api/models';
import { Avatar, initialsOf } from '../../shared/ui/avatar';
import { TMDB } from '../../shared/ui/tmdb';
import { NightSession } from '../data/night-session';

/** Drag this far sideways to vote. */
const THRESHOLD = 90;

/**
 * Everyone swipes the same deck on their own phone: drag, the buttons, or ← →. Matches (everyone
 * yes) pop up for everyone; "bijna" (all but one) appears after ~30 swipes. The host picks.
 */
@Component({
  selector: 'app-night-swipe',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports, Avatar],
  providers: [provideIcons({ lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', '(document:keydown)': 'key($event)' },
  template: `
    <div
      *transloco="let t; prefix: 'movienight.swipe'"
      class="grid gap-6 lg:grid-cols-[1fr_280px]"
      data-testid="night-swipe"
    >
      <div class="flex flex-col items-center">
        <div class="flex w-full max-w-sm flex-wrap items-center justify-center gap-3">
          @for (m of session.members(); track m.id) {
            <span class="text-muted-foreground flex items-center gap-1 text-[11px]">
              <app-avatar
                [initials]="initials(m.name)"
                [seed]="m.userId ?? m.id + 1000"
                [size]="18"
              />
              {{ m.name }}
            </span>
          }
        </div>

        <!-- cards -->
        <div class="relative mt-4 aspect-[2/3] h-[56vh] max-h-[540px] max-w-full select-none">
          @if (!current()) {
            <div class="card absolute inset-0 grid place-items-center p-6 text-center">
              @if (session.more()) {
                <div>
                  <div class="animate-pulse text-3xl" aria-hidden="true">🍿</div>
                  <div class="text-muted-foreground mt-2 text-sm">{{ t('more') }}</div>
                </div>
              } @else {
                <div class="text-muted-foreground text-sm">{{ t('empty') }}</div>
              }
            </div>
          }
          @for (c of stack(); track c.id; let depth = $index) {
            <div
              class="card absolute inset-0 touch-none overflow-hidden shadow-2xl"
              [class.transition-transform]="!(dragging() && depth === 0)"
              [class.duration-200]="!(dragging() && depth === 0)"
              [style.transform]="transform(depth)"
              [style.z-index]="10 - depth"
              (pointerdown)="depth === 0 && down($event)"
              (pointermove)="depth === 0 && move($event)"
              (pointerup)="depth === 0 && up()"
              (pointercancel)="depth === 0 && cancel()"
              [attr.data-testid]="depth === 0 ? 'night-card' : null"
              [attr.aria-hidden]="depth === 0 ? null : 'true'"
            >
              @if (c.poster) {
                <img
                  class="pointer-events-none size-full object-cover"
                  [src]="tmdb + 'w500' + c.poster"
                  alt=""
                  draggable="false"
                />
              } @else {
                <div class="bg-surface-2 size-full"></div>
              }
              @if (depth === 0 && dx() > 40) {
                <span
                  class="font-display border-good text-good absolute top-5 left-5 -rotate-12 rounded border-4 px-2 text-3xl"
                  >{{ t('yesStamp') }}</span
                >
              }
              @if (depth === 0 && dx() < -40) {
                <span
                  class="font-display border-bad text-bad absolute top-5 right-5 rotate-12 rounded border-4 px-2 text-3xl"
                  >{{ t('noStamp') }}</span
                >
              }
              <div
                class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/85 to-transparent p-4 pt-16 text-white"
              >
                <div
                  class="font-display text-2xl leading-tight"
                  [attr.data-testid]="depth === 0 ? 'night-card-title' : null"
                >
                  {{ c.title }}
                </div>
                <div class="text-xs text-white/70">
                  {{ facts(c, t('minutes', { n: c.runtime })) }}
                </div>
                @if (c.imdb) {
                  <span
                    class="mt-2 inline-block rounded bg-[#f5c518] px-1.5 py-0.5 text-[11px] font-bold text-black"
                    >IMDb {{ c.imdb.toFixed(1) }}</span
                  >
                }
              </div>
            </div>
          }
        </div>

        @if (current()) {
          <div class="mt-5 flex items-center gap-5">
            <button
              type="button"
              class="hover:bg-surface-2 grid size-14 place-items-center rounded-full border-2"
              [attr.aria-label]="t('no')"
              (click)="vote(false)"
            >
              <ng-icon name="lucideX" size="24" />
            </button>
            <button
              type="button"
              class="bg-primary text-primary-foreground grid size-14 place-items-center rounded-full text-2xl"
              [attr.aria-label]="t('yes')"
              (click)="vote(true)"
            >
              🍿
            </button>
          </div>
          <p class="text-faint mt-2 hidden text-[11px] [@media(pointer:fine)]:block">
            {{ t('keys') }}
          </p>
        }
      </div>

      <!-- matches so far, then "bijna" -->
      <aside class="card self-start p-4" data-testid="night-matches">
        <div class="label">{{ t('matches') }}</div>
        @for (id of matches(); track id) {
          <div class="mt-2 flex items-center gap-2">
            <span class="min-w-0 flex-1 truncate text-sm font-semibold">{{ title(id) }}</span>
            @if (session.isHost()) {
              <button hlmBtn size="sm" variant="secondary" type="button" (click)="pick(id)">
                {{ t('pick') }}
              </button>
            } @else {
              <span class="text-good text-xs">{{ t('allYes') }}</span>
            }
          </div>
        } @empty {
          <p class="text-muted-foreground mt-1 text-sm">{{ t('noMatches') }}</p>
        }
        @if (almost().length) {
          <div class="label mt-5" data-testid="night-almost">{{ t('almost') }}</div>
          <p class="text-muted-foreground text-xs">{{ t('almostText') }}</p>
          @for (a of almost(); track a.titleId) {
            <div class="mt-2 flex items-center gap-2">
              <span class="min-w-0 flex-1 truncate text-sm">{{ title(a.titleId) }}</span>
              <span class="text-muted-foreground text-xs">{{
                t('almostYes', { yes: a.yes, n: session.members().length })
              }}</span>
              @if (session.isHost()) {
                <button
                  hlmBtn
                  size="sm"
                  variant="secondary"
                  type="button"
                  (click)="pick(a.titleId)"
                >
                  {{ t('pick') }}
                </button>
              }
            </div>
          }
        }
        @if (session.isHost()) {
          <button
            hlmBtn
            size="sm"
            variant="secondary"
            class="mt-4 w-full"
            type="button"
            (click)="end()"
          >
            {{ t('stop') }}
          </button>
        }
      </aside>
    </div>

    <!-- match overlay -->
    @if (matchShown(); as id) {
      <div
        *transloco="let t; prefix: 'movienight.match'"
        class="fixed inset-0 z-50 grid place-items-center bg-black/80 p-6"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="t('title')"
        data-testid="night-match"
      >
        <div class="max-w-xs text-center text-white">
          <div class="h-display text-primary text-5xl">{{ t('title') }}</div>
          @if (session.card(id)?.poster; as poster) {
            <img
              class="mx-auto mt-4 w-40 rounded-ui shadow-2xl"
              [src]="tmdb + 'w342' + poster"
              alt=""
            />
          }
          <div class="font-display mt-3 text-2xl">{{ title(id) }}</div>
          <p class="text-sm text-white/70">{{ t('text') }}</p>
          <div class="mt-5 grid gap-2">
            @if (session.isHost()) {
              <button hlmBtn type="button" (click)="pick(id)">{{ t('pick') }}</button>
            } @else {
              <p class="text-xs text-white/70">{{ t('waitHost') }}</p>
            }
            <button hlmBtn variant="secondary" type="button" (click)="matchShown.set(null)">
              {{ t('keep') }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class NightSwipe {
  protected readonly session = inject(NightSession);
  protected readonly tmdb = TMDB;

  /** Your place in the deck; after a reload you go on where you were. */
  protected readonly index = signal(this.session.self()?.swiped ?? 0);
  protected readonly dx = signal(0);
  protected readonly dragging = signal(false);
  private x0 = 0;
  private busy = false;

  protected readonly current = computed(() => this.cardAt(this.index()));
  /** The top card and the two under it. */
  protected readonly stack = computed(() =>
    [0, 1, 2].map((i) => this.cardAt(this.index() + i)).filter((c): c is FilmCard => c !== null),
  );
  protected readonly matches = computed(() => this.session.night()?.matches ?? []);
  protected readonly almost = computed(() => this.session.night()?.almost ?? []);
  protected readonly matchShown = signal<number | null>(null);
  private readonly seenMatches = new Set<number>();

  constructor() {
    // matches from before this screen (a reload) don't pop up again
    for (const id of this.session.night()?.matches ?? []) this.seenMatches.add(id);
    effect(() => {
      void this.session.ensureDeck(this.index()).catch(() => undefined);
    });
    // a new match pops up for everyone, also when someone else's swipe made it
    effect(() => {
      for (const id of this.matches()) {
        if (!this.seenMatches.has(id)) {
          this.seenMatches.add(id);
          untracked(() => this.matchShown.set(id));
        }
      }
    });
  }

  protected initials(name: string): string {
    return initialsOf(name);
  }

  protected title(id: number): string {
    return this.session.card(id)?.title ?? '…';
  }

  protected facts(c: FilmCard, minutes: string): string {
    return [c.year, c.runtime ? minutes : null, c.genres.slice(0, 2).join(', ')]
      .filter(Boolean)
      .join(' · ');
  }

  protected transform(depth: number): string {
    if (depth === 0) return `translateX(${this.dx()}px) rotate(${this.dx() / 18}deg)`;
    return `translateY(${depth * 10}px) scale(${1 - depth * 0.04})`;
  }

  protected async vote(yes: boolean): Promise<void> {
    const card = this.current();
    if (!card || this.busy || this.matchShown() !== null) return;
    this.busy = true;
    this.dx.set(0);
    this.index.update((i) => i + 1);
    try {
      const match = await this.session.vote(card.id, yes);
      if (match && !this.seenMatches.has(card.id)) {
        this.seenMatches.add(card.id);
        this.matchShown.set(card.id);
      }
    } catch {
      // the vote didn't land: back to that card
      this.index.update((i) => Math.max(0, i - 1));
    } finally {
      this.busy = false;
    }
  }

  protected key(event: KeyboardEvent): void {
    if (this.matchShown() !== null) return;
    if (event.key === 'ArrowRight') void this.vote(true);
    if (event.key === 'ArrowLeft') void this.vote(false);
  }

  protected down(event: PointerEvent): void {
    this.dragging.set(true);
    this.x0 = event.clientX;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  protected move(event: PointerEvent): void {
    if (this.dragging()) this.dx.set(event.clientX - this.x0);
  }

  protected up(): void {
    if (!this.dragging()) return;
    const dx = this.dx();
    this.dragging.set(false);
    if (Math.abs(dx) > THRESHOLD) void this.vote(dx > 0);
    else this.dx.set(0);
  }

  protected cancel(): void {
    this.dragging.set(false);
    this.dx.set(0);
  }

  protected async pick(titleId: number): Promise<void> {
    this.matchShown.set(null);
    await this.session.pick(titleId);
  }

  protected async end(): Promise<void> {
    await this.session.end();
  }

  private cardAt(position: number): FilmCard | null {
    const id = this.session.deck()[position];
    return id === undefined ? null : this.session.card(id);
  }
}

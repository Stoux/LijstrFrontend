import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { watchTogether } from '../../core/api/fn/movie-night/watch-together';
import type { UserRef } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { CurrentGroup } from '../../core/auth/current-group';
import { Preload, preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { FilmStore } from '../../films/data/film-store';
import { memberColor } from '../../films/list/cells';
import { Avatar } from '../../shared/ui/avatar';
import { TMDB } from '../../shared/ui/tmdb';
import { VENN, combos, membersOf, regionLabels } from '../data/night-calc';

/**
 * `/samen-kijken`: pick people, see what you want to see that nobody picked has seen, per
 * combination (a Venn up to four people). IMDb on the cards, no prediction.
 */
@Component({
  selector: 'app-together-page',
  imports: [TranslocoDirective, RouterLink, HlmButtonImports, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'movienight.together'" class="max-w-6xl px-4 py-6 lg:px-8">
      <div class="flex flex-wrap items-end gap-3">
        <div class="min-w-0 flex-1">
          <h1 class="h-display text-4xl lg:text-5xl">{{ t('title') }}</h1>
          <p class="text-muted-foreground mt-1 text-sm">{{ t('intro') }}</p>
        </div>
        <a hlmBtn size="sm" routerLink="/filmavond">{{ t('startNight') }}</a>
      </div>

      <div class="mt-6 grid gap-8 lg:grid-cols-[380px_1fr]">
        <div>
          <div class="flex flex-wrap justify-center gap-2" data-testid="together-people">
            @for (u of pool(); track u.id) {
              <button
                type="button"
                class="chip py-1!"
                [class.chip-on]="picked().includes(u.id)"
                [attr.aria-pressed]="picked().includes(u.id)"
                (click)="flip(u.id)"
              >
                <app-avatar [initials]="u.initials" [seed]="u.id" [color]="u.color" [size]="16" />
                {{ first(u) }}
              </button>
            }
          </div>

          @if (people().length <= 4) {
            <svg
              viewBox="0 0 300 280"
              class="mx-auto mt-3 h-auto w-full max-w-[340px] select-none"
              data-testid="together-venn"
            >
              @for (s of shapes(); track $index; let i = $index) {
                <ellipse
                  [attr.cx]="s.cx"
                  [attr.cy]="s.cy"
                  [attr.rx]="s.rx"
                  [attr.ry]="s.ry"
                  [attr.transform]="'rotate(' + s.rot + ' ' + s.cx + ' ' + s.cy + ')'"
                  [style.fill]="'color-mix(in oklab, ' + color(i) + ' 13%, transparent)'"
                  [style.stroke]="color(i)"
                  stroke-width="2"
                />
              }
              @for (r of labels(); track r.mask) {
                @let n = count(r.mask);
                @let big = r.mask === full() && people().length > 1;
                <g
                  class="cursor-pointer"
                  role="button"
                  [attr.aria-label]="n"
                  (click)="region.set(region() === r.mask ? null : r.mask)"
                >
                  <circle
                    [attr.cx]="r.x"
                    [attr.cy]="r.y"
                    [attr.r]="big ? 18 : 12"
                    [style.fill]="region() === r.mask ? 'var(--primary)' : 'transparent'"
                  />
                  <text
                    [attr.x]="r.x"
                    [attr.y]="r.y"
                    text-anchor="middle"
                    dominant-baseline="central"
                    class="num font-bold"
                    [style.font-size.px]="big ? 22 : 13"
                    [style.fill]="
                      region() === r.mask
                        ? 'var(--primary-foreground)'
                        : n
                          ? 'var(--foreground)'
                          : 'var(--faint)'
                    "
                  >
                    {{ n }}
                  </text>
                </g>
              }
              @for (s of shapes(); track $index; let i = $index) {
                <text
                  [attr.x]="s.lx"
                  [attr.y]="s.ly"
                  text-anchor="middle"
                  [style.fill]="color(i)"
                  style="font-size: 12px; font-weight: 600"
                >
                  {{ i === 0 ? t('you') : first(people()[i]) }}
                </text>
              }
            </svg>
            <p class="text-muted-foreground mt-1 text-center text-xs">{{ t('hint') }}</p>
          } @else {
            <p class="text-muted-foreground mt-4 text-center text-sm">{{ t('tooMany') }}</p>
          }

          <div class="mt-4">
            <div class="label mb-1">{{ t('combos') }}</div>
            @for (c of combinations(); track c.mask) {
              <button
                type="button"
                class="hover:bg-surface-2 flex w-full items-center gap-2 rounded-ui px-1 py-1.5 text-left"
                [class.bg-surface-2]="region() === c.mask"
                (click)="region.set(region() === c.mask ? null : c.mask)"
              >
                <span class="flex -space-x-1.5">
                  @for (i of c.who; track i) {
                    <app-avatar
                      [initials]="people()[i].initials"
                      [seed]="people()[i].id"
                      [color]="people()[i].color"
                      [size]="18"
                    />
                  }
                </span>
                <span class="flex-1 truncate text-xs">{{
                  comboLabel(c.mask, c.who, t('everyone'), t('you'), t('only'))
                }}</span>
                <span class="num text-xs font-bold">{{ c.n }}</span>
              </button>
            }
          </div>
        </div>

        <div>
          @if (data.isLoading() && !view()) {
            <div class="grid grid-cols-3 gap-3 sm:grid-cols-4" aria-busy="true">
              @for (i of [1, 2, 3, 4, 5, 6, 7, 8]; track i) {
                <div class="skeleton aspect-[2/3]"></div>
              }
            </div>
          } @else if (!titles().length) {
            <div class="card p-6 text-center" data-testid="together-empty">
              <div class="text-4xl" aria-hidden="true">🤷</div>
              <div class="mt-2 font-semibold">{{ t('emptyTitle') }}</div>
              <p class="text-muted-foreground mt-1 text-sm">{{ t('emptyText') }}</p>
              <a hlmBtn size="sm" class="mt-4" routerLink="/filmavond">{{ t('startNight') }}</a>
            </div>
          } @else {
            <div class="mb-2 flex items-center gap-2">
              <div class="label flex-1">
                {{
                  heading(t('headingAll'), t('headingClosest'), t('everyone'), t('you'), t('only'))
                }}
              </div>
              @if (region() !== null) {
                <button
                  type="button"
                  class="text-muted-foreground text-xs underline"
                  (click)="region.set(null)"
                >
                  {{ t('showAll') }}
                </button>
              }
            </div>
            <div class="grid grid-cols-3 gap-3 sm:grid-cols-4" data-testid="together-titles">
              @for (x of shown(); track x.titleId) {
                @let card = view()?.cards?.[x.titleId];
                <a [routerLink]="['/film', x.titleId]">
                  <div class="relative">
                    @if (card?.poster) {
                      <img
                        class="aspect-[2/3] w-full rounded-ui object-cover"
                        [src]="tmdb + 'w342' + card?.poster"
                        alt=""
                        loading="lazy"
                      />
                    } @else {
                      <div
                        class="bg-surface-2 grid aspect-[2/3] place-items-center rounded-ui p-2 text-center text-xs"
                      >
                        {{ card?.title }}
                      </div>
                    }
                    <span class="chip absolute top-1 right-1 bg-black/70! text-white!"
                      >{{ x.n }}/{{ people().length }}</span
                    >
                  </div>
                  <div class="mt-1 truncate text-xs font-semibold">{{ card?.title }}</div>
                  <div class="text-muted-foreground flex items-center gap-1 text-[11px]">
                    <span class="flex -space-x-1">
                      @for (i of who(x.mask); track i) {
                        <app-avatar
                          [initials]="people()[i].initials"
                          [seed]="people()[i].id"
                          [color]="people()[i].color"
                          [size]="14"
                        />
                      }
                    </span>
                    @if (card?.imdb; as imdb) {
                      <span class="ml-auto">{{ t('imdb') }} {{ imdb.toFixed(1) }}</span>
                    }
                  </div>
                </a>
              }
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class TogetherPage {
  private readonly preload = inject(Preload);
  private readonly auth = inject(Auth);
  private readonly store = inject(FilmStore);
  private readonly group = inject(CurrentGroup);
  protected readonly tmdb = TMDB;

  /** The others you picked (you're always in). */
  protected readonly picked = signal<number[]>([]);
  protected readonly region = signal<number | null>(null);

  /** Co-members of your films group. */
  protected readonly pool = computed(() =>
    this.store.members().filter((m) => m.id !== this.auth.me()?.id),
  );

  private readonly params = computed(() => ({ users: this.picked() }));
  protected readonly data = resource({
    params: () => this.params(),
    loader: ({ params }) => this.preload.take(watchTogether, params),
  });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly preloaded = preloadedFor(() => [watchTogether, this.params()] as const);
  protected readonly view = computed(() => valueOr(this.data, null) ?? this.preloaded() ?? null);
  /** You first, then the others as asked: bit i of a mask is `people()[i]`. */
  protected readonly people = computed<UserRef[]>(() => this.view()?.users ?? []);
  protected readonly titles = computed(() => this.view()?.titles ?? []);
  protected readonly full = computed(() => (1 << this.people().length) - 1);
  protected readonly shapes = computed(() => VENN[this.people().length] ?? []);
  protected readonly labels = computed(() => regionLabels(this.people().length));
  protected readonly combinations = computed(() =>
    combos(this.view()?.counts ?? {}, this.people().length),
  );
  protected readonly shown = computed(() => {
    const region = this.region();
    const list = region === null ? this.titles() : this.titles().filter((x) => x.mask === region);
    return list.slice(0, 24);
  });

  constructor() {
    effect(() => {
      const slug = this.group.slug();
      if (slug) untracked(() => void this.store.open(slug).catch(() => undefined));
    });
  }

  protected flip(userId: number): void {
    this.region.set(null);
    this.picked.update((ids) =>
      ids.includes(userId) ? ids.filter((id) => id !== userId) : [...ids, userId],
    );
  }

  protected count(mask: number): number {
    return this.view()?.counts?.[mask] ?? 0;
  }

  protected color(i: number): string {
    const person = this.people()[i];
    return memberColor(person?.id ?? i, person?.color);
  }

  protected first(user: UserRef): string {
    return user.displayName.split(' ')[0];
  }

  protected who(mask: number): number[] {
    return membersOf(mask, this.people().length);
  }

  protected comboLabel(
    mask: number,
    who: number[],
    everyone: string,
    you: string,
    only: string,
  ): string {
    if (mask === this.full() && who.length > 1) return everyone;
    const names = who.map((i) => (i === 0 ? you : this.first(this.people()[i]))).join(' + ');
    return who.length === 1 ? `${names} ${only}` : names;
  }

  protected heading(
    all: string,
    closest: string,
    everyone: string,
    you: string,
    only: string,
  ): string {
    const region = this.region();
    if (region === null) return this.titles().some((x) => x.mask === this.full()) ? all : closest;
    return this.comboLabel(region, this.who(region), everyone, you, only);
  }
}

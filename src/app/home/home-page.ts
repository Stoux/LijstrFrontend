import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight, lucidePlay } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { getDashboardFilms } from '../core/api/fn/films/get-dashboard-films';
import type { GroupProgress } from '../core/api/models';
import { Auth } from '../core/auth/auth';
import { LiveStream } from '../core/live/live-stream';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';
import { SuggestionsCard } from '../integrations/suggestions-card';
import { HomeTogether } from '../movienight/together/home-together';
import { OnboardingState } from '../onboarding/onboarding-state';
import { HomeAgenda } from '../series/calendar/home-agenda';
import { UpNext } from '../series/up-next/up-next';
import { HomeFeed } from '../social/home/home-feed';
import { HomeReviews } from '../social/home/home-reviews';

interface TodoRow {
  key: 'todo' | 'noScore' | 'forYou' | 'inbox';
  n: number;
  hot: boolean;
  tab: string | null;
}

/**
 * Home: the "Je loopt N films achter" banner, Up next, a pointer to the inbox's playback,
 * Recente reviews and the Feed; beside them Te doen (each row straight into the right
 * Openstaand bucket), Binnenkort and Samen kijken.
 */
@Component({
  selector: 'app-home-page',
  imports: [
    RouterLink,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    UpNext,
    SuggestionsCard,
    HomeReviews,
    HomeFeed,
    HomeAgenda,
    HomeTogether,
  ],
  providers: [provideIcons({ lucideChevronRight, lucidePlay })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'home'" class="max-w-5xl px-4 pt-4 pb-12 lg:px-8 lg:pt-8">
      <h1 class="h-display text-4xl lg:text-5xl">{{ t('hello', { name: firstName() }) }}</h1>

      @if (!onboarding.done()) {
        <div class="card mt-5 flex flex-wrap items-center gap-3 p-4" data-testid="welcome-nudge">
          <div class="min-w-48 flex-1">
            <div class="font-semibold">{{ t('welcome.title') }}</div>
            <div class="text-muted-foreground text-xs">{{ t('welcome.text') }}</div>
          </div>
          <a hlmBtn size="sm" routerLink="/welkom">{{ t('welcome.start') }}</a>
          <button hlmBtn size="sm" variant="ghost" type="button" (click)="onboarding.finish()">
            {{ t('welcome.dismiss') }}
          </button>
        </div>
      }

      @for (g of groups(); track g.group.id) {
        @if (g.filled.behind) {
          <div
            class="bg-card mt-5 flex flex-wrap items-center gap-3 rounded-card border border-l-4 p-4"
            style="border-left-color: var(--primary)"
            data-testid="behind-banner"
          >
            <div class="min-w-48 flex-1">
              <div class="font-semibold">{{ t('behind', { n: g.filled.open }) }}</div>
              <div class="text-muted-foreground text-xs">
                {{
                  g.filled.low
                    ? t('behindLow', { pct: g.filled.pct })
                    : t('behindText', { pct: g.filled.pct })
                }}
              </div>
              <div class="bg-secondary mt-2 h-1.5 max-w-sm overflow-hidden rounded-full">
                <div class="bg-primary h-full" [style.width.%]="g.filled.pct"></div>
              </div>
            </div>
            <a hlmBtn size="sm" routerLink="/openstaand" [queryParams]="{ focus: 1 }">
              <ng-icon name="lucidePlay" size="11" /> {{ t('focus') }}
            </a>
            <a hlmBtn size="sm" variant="secondary" routerLink="/openstaand">{{
              t('outstanding')
            }}</a>
          </div>
        }
      }

      <!-- desktop: main column + rail; mobile: one column in the prototype's order (wrappers are
           display: contents there, the order classes interleave them) -->
      <div
        class="mt-6 flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start"
      >
        <div class="contents lg:block lg:min-w-0 lg:space-y-10">
          <div class="max-lg:order-1">
            <app-up-next />
            <app-suggestions-card class="mt-5" [teaser]="true" />
          </div>
          <app-home-reviews class="max-lg:order-3" />
          <app-home-feed class="max-lg:order-5" />
        </div>
        <div class="contents lg:block lg:space-y-8">
          <div class="max-lg:order-2">
            @if (dashboard.isLoading() && !dash()) {
              <div class="skeleton h-40" aria-busy="true"></div>
            } @else if (rows().length) {
              <section class="bg-card rounded-card border p-4" data-testid="todo-block">
                <div class="flex items-center gap-2">
                  <h2 class="h-display flex-1 text-2xl">{{ t('todo') }}</h2>
                  <span class="chip chip-on tabular-nums">{{ total() }}</span>
                </div>
                <div class="mt-2 divide-y">
                  @for (r of rows(); track r.key) {
                    <a
                      [routerLink]="r.key === 'inbox' ? '/inbox' : '/openstaand'"
                      [queryParams]="r.tab ? { tab: r.tab } : {}"
                      class="hover:bg-secondary -mx-2 flex items-center gap-3 rounded-ui px-2 py-2.5"
                      [attr.data-testid]="'todo-' + r.key"
                    >
                      <span
                        class="h-display w-12 shrink-0 text-right text-2xl tabular-nums"
                        [class.text-primary]="r.hot"
                        [class.text-muted-foreground]="!r.hot"
                        >{{ r.n }}</span
                      >
                      <span class="min-w-0 flex-1">
                        <span class="block text-sm font-semibold">{{ t('row.' + r.key) }}</span>
                        <span class="text-muted-foreground block truncate text-xs">{{
                          t('rowSub.' + r.key)
                        }}</span>
                      </span>
                      <ng-icon name="lucideChevronRight" size="14" class="text-faint shrink-0" />
                    </a>
                  }
                </div>
              </section>
            } @else if (dash()) {
              <p class="text-muted-foreground text-sm" data-testid="todo-empty">
                {{ t('allDone') }}
              </p>
            }
          </div>
          <app-home-agenda class="max-lg:order-4" />
          @if (auth.can('movies')) {
            <app-home-together class="max-lg:order-6" />
          }
        </div>
      </div>
    </div>
  `,
})
export class HomePage {
  private readonly preload = inject(Preload);
  protected readonly auth = inject(Auth);
  private readonly live = inject(LiveStream);
  protected readonly onboarding = inject(OnboardingState);

  protected readonly dashboard = resource({
    loader: () => this.preload.take(getDashboardFilms, {}),
  });
  /** What the home route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [getDashboardFilms, {}] as const);
  protected readonly dash = computed(() => valueOr(this.dashboard, null) ?? this.first() ?? null);
  protected readonly groups = computed(() => this.dash() ?? ([] as GroupProgress[]));
  protected readonly firstName = computed(() => this.auth.me()?.displayName.split(' ')[0] ?? '');

  /** Summed over your groups (launch: one). */
  protected readonly rows = computed<TodoRow[]>(() => {
    const sum = (k: 'todo' | 'noScore' | 'forYou') =>
      this.groups().reduce((n, g) => n + g.open[k], 0);
    const rows: TodoRow[] = [
      { key: 'todo', n: sum('todo'), hot: true, tab: null },
      { key: 'noScore', n: sum('noScore'), hot: true, tab: 'cijfer' },
      { key: 'forYou', n: sum('forYou'), hot: false, tab: 'voor-jou' },
      // the live badge, so it moves along while you're on home
      { key: 'inbox', n: this.live.inboxCount(), hot: false, tab: null },
    ];
    return rows.filter((r) => r.n > 0);
  });
  protected readonly total = computed(() => this.rows().reduce((n, r) => n + r.n, 0));
}

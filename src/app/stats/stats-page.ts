import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import { type ActivatedRouteSnapshot, Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { CurrentGroup } from '../core/auth/current-group';
import { Preload, preloadAll, preloadedFor } from '../core/preload';
import { Segmented } from '../shared/ui/segmented';
import { groupStats } from '../core/api/fn/stats/group-stats';
import { myStats } from '../core/api/fn/stats/my-stats';
import type { GroupStatsResponse, PersonalStatsResponse } from '../core/api/models';
import type { StatsPeriod, StatsType } from './data/stats-models';
import { valueOr } from '../core/resource';
import { GroupStatsView } from './group-stats';
import { PersonalStatsView } from './personal-stats';

/** URL words for the switches (Dutch, like the rest of the app's query params). */
const PERIOD_OF: Record<string, StatsPeriod> = { '12m': '12m', jaar: 'year', alles: 'all' };
const PERIOD_PARAM: Record<StatsPeriod, string> = { '12m': '12m', year: 'jaar', all: 'alles' };
const TYPE_OF: Record<string, StatsType> = { alles: 'all', films: 'movie', series: 'show' };
const TYPE_PARAM: Record<StatsType, string> = { all: 'alles', movie: 'films', show: 'series' };

const periodOf = (periode: string | null | undefined): StatsPeriod =>
  PERIOD_OF[periode ?? ''] ?? '12m';
const kindOf = (type: string | null | undefined): StatsType => TYPE_OF[type ?? ''] ?? 'all';

/** The page's own call for its scope and switches, so the route's preload lines up. */
function personalCall(period: StatsPeriod, type: StatsType) {
  return [myStats, { period, type }] as const;
}
function groupCall(slug: string, period: StatsPeriod, type: StatsType) {
  return [groupStats, { slug, period, type }] as const;
}

/** Stats open complete (core/preload.ts). */
export const preloadStats = preloadAll((preload, route: ActivatedRouteSnapshot) => {
  const period = periodOf(route.queryParamMap.get('periode'));
  const type = kindOf(route.queryParamMap.get('type'));
  if (route.data['scope'] !== 'group') return [preload.start(...personalCall(period, type))];
  const slug = inject(CurrentGroup).slug();
  return slug ? [preload.start(...groupCall(slug, period, type))] : [];
});

/**
 * Stats, personal (`/stats`) or for the active group (`/stats/groep`): a period switch (12 mnd /
 * this year / alles) and Alles / Films / Series, both in the URL, that every block follows.
 */
@Component({
  selector: 'app-stats-page',
  imports: [
    NgTemplateOutlet,
    TranslocoDirective,
    RouterLink,
    HlmButtonImports,
    Segmented,
    PersonalStatsView,
    GroupStatsView,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'stats'" class="max-w-6xl px-4 py-6 lg:px-8">
      <div class="flex flex-wrap items-end gap-3">
        <div class="min-w-0 flex-1 basis-full sm:basis-auto">
          <h1 class="h-display text-4xl lg:text-5xl">
            {{ scope() === 'group' ? t('groupTitle') : t('title') }}
          </h1>
          <div class="text-muted-foreground text-sm">
            @if (scope() === 'group' && group.group(); as g) {
              {{ g.name }} ·
            }
            {{ t('periodNote.' + period()) }}
          </div>
        </div>
        <app-segmented
          [options]="[
            { id: '12m', label: t('period.12m') },
            { id: 'year', label: t('period.year', { year: thisYear }) },
            { id: 'all', label: t('period.all') },
          ]"
          [value]="period()"
          (valueChange)="go({ periode: periodParam[$event] })"
          data-testid="stats-period"
        />
        <app-segmented
          [options]="[
            { id: 'all', label: t('type.all') },
            { id: 'movie', label: t('type.movie') },
            { id: 'show', label: t('type.show') },
          ]"
          [value]="kind()"
          (valueChange)="go({ type: typeParam[$event] })"
          data-testid="stats-type"
        />
        <div class="flex flex-wrap items-center gap-2">
          <a
            class="chip py-1.5!"
            [class.chip-on]="scope() === 'personal'"
            routerLink="/stats"
            queryParamsHandling="preserve"
            >{{ t('scope.personal') }}</a
          >
          @if (group.slug()) {
            <a
              class="chip py-1.5!"
              [class.chip-on]="scope() === 'group'"
              routerLink="/stats/groep"
              queryParamsHandling="preserve"
              >{{ t('scope.group') }}</a
            >
          }
          <a hlmBtn size="sm" routerLink="/jaar">{{ t('yirButton', { year: thisYear }) }}</a>
        </div>
      </div>

      <!-- hover readout, sticky under the header -->
      <div
        class="bg-background sticky z-20 mt-2 flex h-8 items-center text-sm"
        style="top: var(--stk)"
        aria-live="polite"
      >
        @if (tip()) {
          <span class="chip py-1!" data-testid="stats-tip">{{ tip() }}</span>
        }
      </div>

      @if (scope() === 'personal') {
        @if (personal.error()) {
          <p class="text-muted-foreground text-sm">{{ t('failed') }}</p>
        } @else if (personalShown(); as stats) {
          <app-personal-stats
            [class.opacity-60]="personal.isLoading()"
            [data]="stats"
            [type]="kind()"
            [period]="period()"
            [(tip)]="tip"
          />
        } @else {
          <ng-container [ngTemplateOutlet]="skeleton" />
        }
      } @else {
        @if (groupStats.error()) {
          <p class="text-muted-foreground text-sm">{{ t('failed') }}</p>
        } @else if (groupShown(); as stats) {
          <app-group-stats
            [class.opacity-60]="groupStats.isLoading()"
            [data]="stats"
            [type]="kind()"
            [(tip)]="tip"
          />
        } @else {
          <ng-container [ngTemplateOutlet]="skeleton" />
        }
      }

      <ng-template #skeleton>
        <div class="grid gap-4 md:grid-cols-2" aria-busy="true">
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="skeleton h-56"></div>
          }
        </div>
      </ng-template>
    </div>
  `,
})
export class StatsPage {
  /** From the route data. */
  readonly scope = input.required<'personal' | 'group'>();
  /** `?periode=12m|jaar|alles` */
  readonly periode = input<string>();
  /** `?type=alles|films|series` */
  readonly type = input<string>();

  private readonly preload = inject(Preload);
  private readonly router = inject(Router);
  protected readonly group = inject(CurrentGroup);

  protected readonly thisYear = new Date().getFullYear();
  protected readonly periodParam = PERIOD_PARAM;
  protected readonly typeParam = TYPE_PARAM;
  protected readonly tip = signal('');

  protected readonly period = computed(() => periodOf(this.periode()));
  /** Alles / Films / Series as the API says it. */
  protected readonly kind = computed(() => kindOf(this.type()));

  private readonly personalParams = computed(() =>
    this.scope() === 'personal' ? personalCall(this.period(), this.kind()) : null,
  );
  private readonly groupParams = computed(() => {
    const slug = this.group.slug();
    return this.scope() === 'group' && slug ? groupCall(slug, this.period(), this.kind()) : null;
  });
  protected readonly personal = resource({
    params: () => this.personalParams()?.[1],
    loader: ({ params }) => this.preload.take(myStats, params),
  });
  protected readonly groupStats = resource({
    params: () => this.groupParams()?.[1],
    loader: ({ params }) => this.preload.take(groupStats, params),
  });
  /** What the route preloaded, for the first render. */
  private readonly firstPersonal = preloadedFor(() => this.personalParams());
  private readonly firstGroup = preloadedFor(() => this.groupParams());
  /** The last answer stays on screen (dimmed) while a switch loads, no skeleton flash. */
  protected readonly personalShown = linkedSignal<
    PersonalStatsResponse | undefined,
    PersonalStatsResponse | undefined
  >({
    source: () => valueOr(this.personal, undefined) ?? this.firstPersonal(),
    computation: (value, previous) => value ?? previous?.value,
  });
  protected readonly groupShown = linkedSignal<
    GroupStatsResponse | undefined,
    GroupStatsResponse | undefined
  >({
    source: () => valueOr(this.groupStats, undefined) ?? this.firstGroup(),
    computation: (value, previous) => value ?? previous?.value,
  });

  protected go(params: Record<string, string>): void {
    this.tip.set('');
    void this.router.navigate([], {
      queryParams: params,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}

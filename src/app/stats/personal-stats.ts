import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown, lucideChevronUp } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { Language } from '../core/i18n/i18n';
import { formatScore } from '../shared/calc/scores';
import type { ConnectionName, PersonalStatsResponse, TitleCard } from '../core/api/models';
import { isShow, titleLink } from '../shared/titles/title-path';
import { Avatar } from '../shared/ui/avatar';
import { ScoreBadge } from '../shared/ui/score-badge';
import { ShortDatePipe } from '../shared/ui/short-date.pipe';
import {
  type BucketView,
  bucketView,
  diffPct,
  formatCount,
  hoursOf,
  maxHours,
} from './data/stats-calc';
import { type StatsPeriod, type StatsType, titleOf, userOf } from './data/stats-models';

const WHERE_COLORS = [
  'var(--chart-film)',
  'var(--chart-show)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--muted-foreground)',
];

/** "Jij vs IMDb": a 4 point difference fills half the row. */
const IMDB_RANGE = 4;

/** The personal blocks of `/stats`, every one follows the period and type switch. */
@Component({
  selector: 'app-personal-stats',
  imports: [
    NgIcon,
    NgTemplateOutlet,
    TranslocoDirective,
    RouterLink,
    Avatar,
    ScoreBadge,
    ShortDatePipe,
  ],
  providers: [provideIcons({ lucideChevronDown, lucideChevronUp })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ng-container *transloco="let t; prefix: 'stats'">
      @if (empty()) {
        <div class="card max-w-xl p-5" data-testid="stats-empty">
          <b>{{ t('empty.title') }}</b>
          <p class="text-muted-foreground mt-1 text-sm">
            {{ period() === 'all' ? t('empty.textAll') : t('empty.text') }}
          </p>
        </div>
      } @else {
        <div class="grid gap-4 md:grid-cols-2">
          <!-- headline numbers -->
          <section
            class="grid grid-cols-2 gap-3 sm:grid-cols-4 md:col-span-2"
            data-testid="stats-kpis"
          >
            @for (k of kpis(); track k.label) {
              <div class="card p-4">
                <div class="label">{{ t(k.label) }}</div>
                <div class="h-display num mt-1 text-4xl">{{ k.value }}</div>
                <div class="text-muted-foreground text-xs">{{ t(k.note, k.params) }}</div>
              </div>
            }
          </section>

          <!-- watch time per month (or year) -->
          <section class="card p-4 md:col-span-2" data-testid="stats-watchtime">
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-semibold">
                {{ period() === 'all' ? t('watchTime.perYear') : t('watchTime.perMonth') }}
              </h2>
              <div class="flex items-center gap-3 text-xs">
                @if (type() !== 'show') {
                  <span class="flex items-center gap-1">
                    <span class="bg-chart-film size-3 rounded-sm"></span>{{ t('type.movie') }}
                  </span>
                }
                @if (type() !== 'movie') {
                  <span class="flex items-center gap-1">
                    <span class="bg-chart-show size-3 rounded-sm"></span>{{ t('type.show') }}
                  </span>
                }
                <ng-container
                  [ngTemplateOutlet]="toggle"
                  [ngTemplateOutletContext]="{ key: 'watch', label: t('expand') }"
                />
              </div>
            </div>
            <div
              class="mt-4 flex items-end gap-1.5"
              [style.height.px]="isOpen('watch') ? 220 : 120"
            >
              @for (b of buckets(); track b.key) {
                <div
                  class="flex h-full flex-1 flex-col justify-end gap-[2px]"
                  (mouseenter)="
                    tip.set(
                      t('watchTime.tip', {
                        label: b.label,
                        films: b.films,
                        filmHours: b.filmHours,
                        episodes: b.episodes,
                        showHours: b.showHours,
                      })
                    )
                  "
                  (mouseleave)="tip.set('')"
                  data-testid="stats-bar"
                >
                  @if (type() !== 'movie') {
                    <div
                      class="bg-chart-show rounded-t"
                      [style.height.%]="(b.showHours / max()) * 100"
                    ></div>
                  }
                  @if (type() !== 'show') {
                    <div
                      class="bg-chart-film"
                      [class.rounded-t]="type() === 'movie'"
                      [style.height.%]="(b.filmHours / max()) * 100"
                    ></div>
                  }
                </div>
              }
            </div>
            <div class="mt-1 flex gap-1.5">
              @for (b of buckets(); track b.key) {
                <div class="text-muted-foreground flex-1 text-center text-[10px]">
                  {{ b.short }}
                </div>
              }
            </div>
            @if (isOpen('watch')) {
              <table class="mt-3 w-full text-xs" data-testid="stats-watchtime-table">
                <thead>
                  <tr class="text-muted-foreground">
                    <th class="text-left font-normal">
                      {{ period() === 'all' ? t('watchTime.year') : t('watchTime.month') }}
                    </th>
                    <th class="text-right font-normal">{{ t('type.movie') }}</th>
                    <th class="text-right font-normal">{{ t('type.show') }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (b of buckets(); track b.key) {
                    <tr class="border-t">
                      <td>{{ b.label }}</td>
                      <td class="num text-right">
                        {{ t('watchTime.filmCell', { films: b.films, hours: b.filmHours }) }}
                      </td>
                      <td class="num text-right">
                        {{ t('watchTime.showCell', { episodes: b.episodes, hours: b.showHours }) }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          </section>

          <!-- how you score -->
          <section class="card p-4" data-testid="stats-scoring">
            <div class="flex items-center justify-between">
              <h2 class="font-semibold">{{ t('scoring.title') }}</h2>
              <ng-container
                [ngTemplateOutlet]="toggle"
                [ngTemplateOutletContext]="{ key: 'scoring', label: t('expand') }"
              />
            </div>
            <div class="text-muted-foreground text-xs">
              {{
                t('scoring.note', {
                  avg: score(stats().scoring.avg),
                  n: stats().scoring.n,
                  noun: t('noun.' + type()),
                })
              }}
              @if (type() !== 'movie') {
                · {{ t('scoring.showNote') }}
              }
            </div>
            <div class="mt-3 flex items-end gap-1" [style.height.px]="isOpen('scoring') ? 160 : 90">
              @for (n of stats().scoring.dist; track $index) {
                <div
                  class="flex h-full flex-1 flex-col justify-end"
                  (mouseenter)="
                    tip.set(
                      t('scoring.tip', {
                        from: $index,
                        to: $index + 1,
                        n,
                        noun: t('noun.' + type()),
                      })
                    )
                  "
                  (mouseleave)="tip.set('')"
                >
                  <div class="bg-primary rounded-t" [style.height.%]="(n / distMax()) * 100"></div>
                </div>
              }
            </div>
            <div class="mt-1 flex gap-1">
              @for (n of stats().scoring.dist; track $index) {
                <div class="text-muted-foreground flex-1 text-center text-[10px]">{{ $index }}</div>
              }
            </div>
          </section>

          <!-- genres -->
          <section class="card p-4" data-testid="stats-genres">
            <div class="flex items-center justify-between">
              <h2 class="font-semibold">{{ t('genres.title') }}</h2>
              <ng-container
                [ngTemplateOutlet]="toggle"
                [ngTemplateOutletContext]="{ key: 'genres', label: t('expand') }"
              />
            </div>
            <div class="mt-3 space-y-1.5">
              @for (g of genres(); track g.id) {
                <div
                  class="flex items-center gap-2 text-sm"
                  (mouseenter)="
                    tip.set(
                      t('genres.tip', {
                        name: g.name,
                        n: g.n,
                        noun: t('noun.' + type()),
                        avg: score(g.avg),
                      })
                    )
                  "
                  (mouseleave)="tip.set('')"
                >
                  <span class="w-28 truncate">{{ g.name }}</span>
                  <div class="bg-surface-2 h-3 flex-1 rounded-r">
                    <div
                      class="bg-primary h-full rounded-r"
                      [style.width.%]="(g.n / genreMax()) * 100"
                    ></div>
                  </div>
                  <span class="num w-8 text-right text-xs">{{ g.n }}</span>
                  @if (g.avg !== null && g.avg !== undefined) {
                    <app-score-badge class="w-10" [score]="g.avg" [solid]="false" />
                  } @else {
                    <span class="w-10"></span>
                  }
                </div>
              } @empty {
                <p class="text-muted-foreground text-sm">{{ t('none') }}</p>
              }
            </div>
          </section>

          <!-- streaks and records -->
          <section class="card p-4" data-testid="stats-records">
            <h2 class="font-semibold">{{ t('records.title') }}</h2>
            <dl class="mt-3 grid grid-cols-2 gap-3 text-sm">
              @let r = records();
              @if (type() !== 'movie') {
                @if (r.binge; as b) {
                  <div>
                    <dt class="label">{{ t('records.binge') }}</dt>
                    <dd class="h-display num text-3xl">
                      {{ t('records.bingeValue', { n: b.n }) }}
                    </dd>
                    <dd class="text-muted-foreground truncate text-xs">
                      <a class="hover:underline" [routerLink]="link(b.show)">{{ b.show.title }}</a>,
                      {{ b.date | shortDate: lang() }}
                    </dd>
                  </div>
                }
                <div>
                  <dt class="label">{{ t('records.finished') }}</dt>
                  <dd class="h-display num text-3xl">
                    {{ t('records.finishedValue', { n: r.finished }) }}
                  </dd>
                  <dd class="text-muted-foreground text-xs">
                    {{
                      r.stopped ? t('records.stopped', { n: r.stopped }) : t('records.noneStopped')
                    }}
                  </dd>
                </div>
              }
              @if (r.streak; as s) {
                <div>
                  <dt class="label">{{ t('records.streak') }}</dt>
                  <dd class="h-display num text-3xl">{{ t('records.days', { n: s.days }) }}</dd>
                  <dd class="text-muted-foreground text-xs">
                    {{ s.from | shortDate: lang() }} – {{ s.to | shortDate: lang() }}
                  </dd>
                </div>
              }
              @if (type() !== 'show' && r.rewatched; as rw) {
                <div>
                  <dt class="label">{{ t('records.rewatched') }}</dt>
                  <dd class="h-display num text-3xl">{{ rw.n }}×</dd>
                  <dd class="text-muted-foreground truncate text-xs">
                    <a class="hover:underline" [routerLink]="link(rw.title)">{{
                      rw.title.title
                    }}</a>
                  </dd>
                </div>
              }
              @if (r.strictest; as st) {
                <div>
                  <dt class="label">{{ t('records.strictest') }}</dt>
                  <dd class="h-display num text-3xl">{{ score(st.score) }}</dd>
                  <dd class="text-muted-foreground truncate text-xs">
                    <a class="hover:underline" [routerLink]="link(st.title)">{{
                      st.title.title
                    }}</a>
                  </dd>
                </div>
              }
            </dl>
          </section>

          <!-- where you watched -->
          @if (where().length) {
            <section class="card p-4" data-testid="stats-where">
              <h2 class="font-semibold">{{ t('where.title') }}</h2>
              <div class="mt-3 flex h-4 gap-[2px] overflow-hidden rounded-ui">
                @for (w of where(); track w.key) {
                  <div
                    [style.width.%]="w.pct"
                    [style.background]="w.color"
                    (mouseenter)="tip.set(whereLabel(w, t) + ': ' + w.pct + '%')"
                    (mouseleave)="tip.set('')"
                  ></div>
                }
              </div>
              <div class="mt-3 grid grid-cols-2 gap-1 text-sm">
                @for (w of where(); track w.key) {
                  <div class="flex min-w-0 items-center gap-2">
                    <span class="size-2.5 shrink-0 rounded-sm" [style.background]="w.color"></span>
                    <span class="flex-1 truncate">{{ whereLabel(w, t) }}</span>
                    <span class="num text-muted-foreground">{{ w.pct }}%</span>
                  </div>
                }
              </div>
            </section>
          }

          <!-- you vs IMDb -->
          @if (stats().vsImdb.length) {
            <section class="card p-4 md:col-span-2" data-testid="stats-imdb">
              <div class="flex items-center justify-between">
                <h2 class="font-semibold">{{ t('imdb.title') }}</h2>
                <ng-container
                  [ngTemplateOutlet]="toggle"
                  [ngTemplateOutletContext]="{ key: 'imdb', label: t('expand') }"
                />
              </div>
              <div class="mt-3 space-y-1">
                @for (d of imdb(); track d.title.id) {
                  <a
                    class="grid grid-cols-[minmax(0,8rem)_1fr_1fr_2.75rem] items-center gap-2 text-sm sm:grid-cols-[10rem_1fr_1fr_2.75rem]"
                    [routerLink]="link(d.title)"
                    (mouseenter)="
                      tip.set(
                        t('imdb.tip', {
                          title: d.title.title,
                          me: score(d.me),
                          imdb: score(d.imdb),
                        })
                      )
                    "
                    (mouseleave)="tip.set('')"
                  >
                    <span class="truncate">
                      {{ d.title.title }}
                      @if (isShow(d.title) && type() === 'all') {
                        <span class="text-muted-foreground">({{ t('showTag') }})</span>
                      }
                    </span>
                    <div class="flex justify-end">
                      @if (d.diff < 0) {
                        <div
                          class="bg-chart-show h-3 rounded-l"
                          [style.width.%]="barPct(d.diff)"
                        ></div>
                      }
                    </div>
                    <div class="flex border-l">
                      @if (d.diff >= 0) {
                        <div
                          class="bg-chart-film h-3 rounded-r"
                          [style.width.%]="barPct(d.diff)"
                        ></div>
                      }
                    </div>
                    <span class="num text-right text-xs">{{ signed(d.diff) }}</span>
                  </a>
                }
              </div>
              <div class="text-muted-foreground mt-2 flex flex-wrap gap-4 text-xs">
                <span class="flex items-center gap-1">
                  <span class="bg-chart-show size-3 rounded-sm"></span>{{ t('imdb.lower') }}
                </span>
                <span class="flex items-center gap-1">
                  <span class="bg-chart-film size-3 rounded-sm"></span>{{ t('imdb.higher') }}
                </span>
              </div>
            </section>
          }

          <!-- compare with co-members -->
          @if (compare().length) {
            <section class="card p-4 md:col-span-2" data-testid="stats-compare">
              <h2 class="font-semibold">{{ t('compare.title') }}</h2>
              <div class="text-muted-foreground text-xs">{{ t('compare.text') }}</div>
              <div class="mt-3 flex flex-wrap gap-2">
                @for (c of compare(); track c.user.id) {
                  <a
                    class="chip hover:text-foreground py-1!"
                    [routerLink]="['/profiel', c.user.username]"
                    (mouseenter)="tip.set(t('compare.tip', { name: c.user.displayName, n: c.n }))"
                    (mouseleave)="tip.set('')"
                  >
                    <app-avatar
                      [initials]="c.user.initials"
                      [seed]="c.user.id"
                      [color]="c.user.color"
                      [size]="16"
                    />
                    <span>{{ c.user.displayName }}</span>
                    <b class="num">{{
                      c.pct !== null && c.pct !== undefined ? c.pct + '%' : '–'
                    }}</b>
                  </a>
                }
              </div>
            </section>
          }
        </div>
      }

      <ng-template #toggle let-key="key" let-label="label">
        <button
          type="button"
          class="text-muted-foreground hover:text-foreground"
          [attr.aria-label]="label"
          [attr.aria-expanded]="isOpen(key)"
          (click)="flip(key)"
        >
          <ng-icon [name]="isOpen(key) ? 'lucideChevronUp' : 'lucideChevronDown'" size="16" />
        </button>
      </ng-template>
    </ng-container>
  `,
})
export class PersonalStatsView {
  /** The whole answer: stats plus the title / person / connection maps. */
  readonly data = input.required<PersonalStatsResponse>();
  protected readonly stats = computed(() => this.data().stats);
  readonly type = input.required<StatsType>();
  readonly period = input.required<StatsPeriod>();
  /** The hover readout above the blocks. */
  readonly tip = model('');

  protected readonly lang = inject(Language).current;
  private readonly opened = signal<ReadonlySet<string>>(new Set());

  protected readonly empty = computed(() => {
    const k = this.stats().kpis;
    return k.films + k.episodes + k.scored + k.shows === 0;
  });

  protected readonly kpis = computed(() => {
    const k = this.stats().kpis;
    const type = this.type();
    const lang = this.lang();
    const hours = {
      label: 'kpi.hours',
      value: formatCount(hoursOf(k.minutes), lang) + 'u',
      note: 'kpi.hoursNote.' + this.period(),
      params: {},
    };
    const middle =
      type === 'show'
        ? {
            label: 'kpi.shows',
            value: formatCount(k.shows, lang),
            note: 'kpi.showsNote',
            params: { n: k.showsFinished },
          }
        : {
            label: 'kpi.films',
            value: formatCount(k.films, lang),
            note: 'kpi.filmsNote',
            params: { n: formatCount(k.filmsScored, lang) },
          };
    const third =
      type === 'movie'
        ? {
            label: 'kpi.rewatches',
            value: formatCount(k.rewatches, lang),
            note: 'kpi.rewatchesNote',
            params: {},
          }
        : {
            label: 'kpi.episodes',
            value: formatCount(k.episodes, lang),
            note: 'kpi.episodesNote',
            params: { n: k.shows },
          };
    const avg = {
      label: 'kpi.avg',
      value: formatScore(k.avg),
      note: 'kpi.avgNote.' + type,
      params: { n: formatCount(k.scored, lang) },
    };
    return [hours, middle, third, avg];
  });

  protected readonly buckets = computed<BucketView[]>(() =>
    this.stats().buckets.map((b) => bucketView(b, this.lang())),
  );
  protected readonly max = computed(() => maxHours(this.buckets(), this.type()));
  protected readonly distMax = computed(() => Math.max(1, ...this.stats().scoring.dist));
  protected readonly genres = computed(() =>
    this.stats().genres.slice(0, this.isOpen('genres') ? 12 : 5),
  );
  protected readonly genreMax = computed(() => Math.max(1, ...this.stats().genres.map((g) => g.n)));
  protected readonly where = computed(() =>
    this.stats().where.map((w, i) => ({
      ...w,
      key: w.connectionId ? 'c' + w.connectionId : w.kind,
      connection: w.connectionId ? (this.data().connections[w.connectionId] ?? null) : null,
      color: WHERE_COLORS[Math.min(i, WHERE_COLORS.length - 1)],
    })),
  );
  protected readonly imdb = computed(() =>
    this.stats()
      .vsImdb.slice(0, this.isOpen('imdb') ? 14 : 6)
      .map((d) => ({ ...d, title: titleOf(this.data(), d.titleId) })),
  );
  protected readonly records = computed(() => {
    const r = this.stats().records;
    const title = (id: number) => titleOf(this.data(), id);
    return {
      ...r,
      binge: r.binge ? { ...r.binge, show: title(r.binge.titleId) } : null,
      rewatched: r.rewatched ? { ...r.rewatched, title: title(r.rewatched.titleId) } : null,
      strictest: r.strictest ? { ...r.strictest, title: title(r.strictest.titleId) } : null,
    };
  });
  protected readonly compare = computed(() =>
    this.stats().compare.map((c) => ({ ...c, user: userOf(this.data(), c.userId) })),
  );

  protected isOpen(key: string): boolean {
    return this.opened().has(key);
  }

  protected flip(key: string): void {
    this.opened.update((set) => {
      const next = new Set(set);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  protected score(value: number | null | undefined): string {
    return formatScore(value);
  }

  protected signed(diff: number): string {
    return (diff > 0 ? '+' : diff < 0 ? '−' : '') + Math.abs(diff).toFixed(1);
  }

  protected barPct(diff: number): number {
    return diffPct(diff, IMDB_RANGE);
  }

  protected link(title: TitleCard): (string | number)[] {
    return titleLink(title);
  }

  protected isShow(title: TitleCard): boolean {
    return isShow(title);
  }

  protected whereLabel(
    w: { kind: string; connection: ConnectionName | null },
    t: (key: string) => string,
  ): string {
    return w.connection?.name ?? t('where.kind.' + w.kind);
  }
}

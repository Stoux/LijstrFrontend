import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { GroupStatsResponse, TitleCard, UserRef } from '../core/api/models';
import { Auth } from '../core/auth/auth';
import { formatScore } from '../shared/calc/scores';
import { isShow, titleLink } from '../shared/titles/title-path';
import { Avatar } from '../shared/ui/avatar';
import { TMDB } from '../shared/ui/tmdb';
import { diffPct, extremes, stripPct } from './data/stats-calc';
import { type StatsType, titleOf, userOf } from './data/stats-models';

/** "Wij vs IMDb": a 2 point difference fills half the row. */
const IMDB_RANGE = 2;

/** The group blocks of `/stats/groep`, for the active group. */
@Component({
  selector: 'app-group-stats',
  imports: [TranslocoDirective, RouterLink, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'stats.group'" class="grid gap-4 md:grid-cols-2">
      <!-- average per member on a 5-9 strip -->
      <section class="card p-4 md:col-span-2" data-testid="stats-strict">
        <h2 class="font-semibold">{{ t('strict.title') }}</h2>
        <div class="relative mx-3 mt-6 mb-8 h-10">
          <div class="bg-line absolute inset-x-0 top-1/2 h-px"></div>
          @for (v of [5, 6, 7, 8, 9]; track v) {
            <div
              class="text-muted-foreground absolute top-1/2 mt-3 -translate-x-1/2 text-[10px]"
              [style.left.%]="strip(v)"
            >
              {{ v }}
            </div>
          }
          @for (m of ranked(); track m.user.id) {
            <div
              class="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
              [style.left.%]="strip(m.avg)"
              (mouseenter)="
                tip.set(t('strict.tip', { name: m.user.displayName, avg: score(m.avg), n: m.n }))
              "
              (mouseleave)="tip.set('')"
            >
              <app-avatar
                [initials]="m.user.initials"
                [seed]="m.user.id"
                [color]="m.user.color"
                [size]="26"
                [name]="m.user.displayName"
              />
            </div>
          }
        </div>
        @if (extremes(); as e) {
          <p class="text-sm">
            <b>{{ e.strictest.user.displayName }}</b>
            {{ t('strict.strictest', { avg: score(e.strictest.avg) }) }},
            <b>{{ e.kindest.user.displayName }}</b>
            {{ t('strict.kindest', { avg: score(e.kindest.avg) }) }}
          </p>
        } @else {
          <p class="text-muted-foreground text-sm">{{ t('strict.few') }}</p>
        }
      </section>

      <!-- taste overlap, films, all-time -->
      <section class="card overflow-x-auto p-4" data-testid="stats-overlap">
        <h2 class="font-semibold">{{ t('overlap.title') }}</h2>
        <div class="text-muted-foreground text-xs">{{ t('overlap.text') }}</div>
        <div
          class="mt-3 grid max-w-md min-w-[320px] items-center gap-[2px]"
          [style.grid-template-columns]="'60px repeat(' + stats().overlap.users.length + ', 1fr)'"
        >
          <div></div>
          @for (u of stats().overlap.users; track u.id) {
            <div class="text-muted-foreground truncate text-center text-[10px]">{{ first(u) }}</div>
          }
          @for (a of stats().overlap.users; track a.id; let i = $index) {
            <div class="truncate text-[11px]">{{ first(a) }}</div>
            @for (b of stats().overlap.users; track b.id; let j = $index) {
              @let pct = stats().overlap.pct[i]?.[j] ?? null;
              <div
                class="num grid aspect-square place-items-center rounded-sm text-[9px]"
                [style.background]="
                  i === j ? 'var(--surface-2)' : pct === null ? 'transparent' : cellColor(pct)
                "
                [style.border]="i !== j && pct === null ? '1px dashed var(--line)' : null"
                [style.color]="pct !== null && pct > 60 ? '#fff' : null"
                (mouseenter)="
                  tip.set(
                    i === j
                      ? first(a)
                      : t('overlap.tip', { a: first(a), b: first(b), pct: pct ?? '?' })
                  )
                "
                (mouseleave)="tip.set('')"
              >
                {{ i === j || pct === null ? '' : pct }}
              </div>
            }
          }
        </div>
      </section>

      <!-- who watches the most (series) -->
      @if (type() !== 'movie' && stats().watchers.length) {
        <section class="card p-4" data-testid="stats-watchers">
          <h2 class="font-semibold">{{ t('watchers.title') }}</h2>
          <div class="text-muted-foreground text-xs">{{ t('watchers.text') }}</div>
          <div class="mt-3 space-y-1.5">
            @for (w of stats().watchers.slice(0, 8); track w.user.id) {
              <div
                class="flex items-center gap-2 text-sm"
                (mouseenter)="
                  tip.set(t('watchers.tip', { name: w.user.displayName, n: w.episodes }))
                "
                (mouseleave)="tip.set('')"
              >
                <app-avatar
                  [initials]="w.user.initials"
                  [seed]="w.user.id"
                  [color]="w.user.color"
                  [size]="18"
                />
                <span class="w-20 truncate">{{
                  w.user.id === meId() ? t('you') : first(w.user)
                }}</span>
                <div class="bg-surface-2 h-3 flex-1 rounded-r">
                  <div
                    class="bg-chart-show h-full rounded-r"
                    [style.width.%]="(w.episodes / watcherMax()) * 100"
                  ></div>
                </div>
                <span class="num w-10 text-right text-xs">{{ w.episodes }}</span>
              </div>
            }
          </div>
        </section>
      }

      <!-- most divisive -->
      <section class="card p-4" data-testid="stats-divisive">
        <h2 class="font-semibold">{{ t('divisive.title') }}</h2>
        <div class="mt-3 space-y-2">
          @for (d of stats().divisive.slice(0, 6); track d.title.id) {
            <a
              class="block"
              [routerLink]="link(d.title)"
              (mouseenter)="
                tip.set(
                  t('divisive.tip', { title: d.title.title, min: score(d.min), max: score(d.max) })
                )
              "
              (mouseleave)="tip.set('')"
            >
              <div class="truncate text-sm">
                {{ d.title.title }}
                @if (isShow(d.title) && type() === 'all') {
                  <span class="text-muted-foreground">({{ t('showTag') }})</span>
                }
              </div>
              <div class="relative mx-1.5 mt-0.5 h-4">
                <div
                  class="bg-line absolute top-1/2 h-0.5 -translate-y-1/2 rounded"
                  [style.left.%]="d.min * 10"
                  [style.width.%]="(d.max - d.min) * 10"
                ></div>
                @for (s of d.scores; track s.userId) {
                  <span
                    class="bg-primary absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style="box-shadow: 0 0 0 2px var(--surface)"
                    [style.left.%]="s.score * 10"
                  ></span>
                }
              </div>
            </a>
          } @empty {
            <p class="text-muted-foreground text-sm">{{ t('none') }}</p>
          }
        </div>
      </section>

      <!-- consensus -->
      <section class="card p-4" data-testid="stats-consensus">
        <h2 class="font-semibold">{{ t('consensus.title') }}</h2>
        <div class="mt-3 grid grid-cols-4 gap-2">
          @for (d of stats().consensus.slice(0, 8); track d.title.id) {
            <a [routerLink]="link(d.title)" [attr.aria-label]="d.title.title">
              @if (d.title.poster) {
                <img
                  class="aspect-[2/3] w-full rounded-ui object-cover"
                  [src]="tmdb + 'w154' + d.title.poster"
                  alt=""
                  loading="lazy"
                />
              } @else {
                <div
                  class="bg-surface-2 grid aspect-[2/3] place-items-center rounded-ui p-1 text-center text-[10px]"
                >
                  {{ d.title.title }}
                </div>
              }
              <div class="num mt-1 text-center text-[11px]">
                {{ score(d.avg) }} ±{{ score(d.spread) }}
              </div>
            </a>
          } @empty {
            <p class="text-muted-foreground col-span-4 text-sm">{{ t('none') }}</p>
          }
        </div>
      </section>

      <!-- us vs IMDb -->
      @if (stats().vsImdb.length) {
        <section class="card p-4" data-testid="stats-group-imdb">
          <h2 class="font-semibold">{{ t('imdb.title') }}</h2>
          <div class="text-muted-foreground text-xs">{{ t('imdb.text') }}</div>
          <div class="mt-3 space-y-1">
            @for (d of stats().vsImdb.slice(0, 8); track d.title.id) {
              <div
                class="grid grid-cols-[minmax(0,7rem)_1fr_1fr_2.5rem] items-center gap-1 text-xs"
                (mouseenter)="
                  tip.set(
                    t('imdb.tip', { title: d.title.title, avg: score(d.avg), imdb: score(d.imdb) })
                  )
                "
                (mouseleave)="tip.set('')"
              >
                <a class="truncate hover:underline" [routerLink]="link(d.title)">{{
                  d.title.title
                }}</a>
                <div class="flex justify-end">
                  @if (d.diff < 0) {
                    <div
                      class="bg-chart-show h-2.5 rounded-l"
                      [style.width.%]="barPct(d.diff)"
                    ></div>
                  }
                </div>
                <div class="flex border-l">
                  @if (d.diff >= 0) {
                    <div
                      class="bg-chart-film h-2.5 rounded-r"
                      [style.width.%]="barPct(d.diff)"
                    ></div>
                  }
                </div>
                <span class="num text-right">{{ signed(d.diff) }}</span>
              </div>
            }
          </div>
          <div class="text-muted-foreground mt-2 flex flex-wrap gap-3 text-xs">
            <span class="flex items-center gap-1">
              <span class="bg-chart-film size-3 rounded-sm"></span>{{ t('imdb.milder') }}
            </span>
            <span class="flex items-center gap-1">
              <span class="bg-chart-show size-3 rounded-sm"></span>{{ t('imdb.stricter') }}
            </span>
          </div>
        </section>
      }
    </div>
  `,
})
export class GroupStatsView {
  /** The whole answer: stats plus the title / person maps. */
  readonly data = input.required<GroupStatsResponse>();
  readonly type = input.required<StatsType>();

  /** The blocks with their ids resolved to cards and people. */
  protected readonly stats = computed(() => {
    const data = this.data();
    const s = data.stats;
    const user = (id: number) => userOf(data, id);
    const title = (id: number) => titleOf(data, id);
    return {
      members: s.members.map((m) => ({ ...m, user: user(m.userId) })),
      overlap: {
        users: s.overlap.userIds.map(user),
        pct: s.overlap.pct as (number | null)[][],
      },
      watchers: s.watchers.map((w) => ({ ...w, user: user(w.userId) })),
      divisive: s.divisive.map((d) => ({ ...d, title: title(d.titleId) })),
      consensus: s.consensus.map((d) => ({ ...d, title: title(d.titleId) })),
      vsImdb: s.vsImdb.map((d) => ({ ...d, title: title(d.titleId) })),
    };
  });
  readonly tip = model('');

  protected readonly tmdb = TMDB;
  private readonly auth = inject(Auth);
  protected readonly meId = computed(() => this.auth.me()?.id ?? null);

  /** Members with an average, strictest first (the strip shows everyone with one). */
  protected readonly ranked = computed(() =>
    this.stats()
      .members.filter((m): m is typeof m & { avg: number } => m.avg !== null && m.avg !== undefined)
      .sort((a, b) => a.avg - b.avg),
  );
  protected readonly extremes = computed(() => extremes(this.stats().members));
  protected readonly watcherMax = computed(() =>
    Math.max(1, ...this.stats().watchers.map((w) => w.episodes)),
  );

  protected strip(avg: number): number {
    return stripPct(avg);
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

  protected first(user: UserRef): string {
    return user.displayName.split(' ')[0];
  }

  protected cellColor(pct: number): string {
    return `color-mix(in oklab, var(--chart-film) ${pct}%, var(--surface-2))`;
  }

  protected link(title: TitleCard): (string | number)[] {
    return titleLink(title);
  }

  protected isShow(title: TitleCard): boolean {
    return isShow(title);
  }
}

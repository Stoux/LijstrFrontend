import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Auth } from '../../core/auth/auth';
import { preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { formatScore } from '../../shared/calc/scores';
import { Avatar } from '../../shared/ui/avatar';
import { TMDB } from '../../shared/ui/tmdb';
import { SocialApi } from '../data/social-api';
import type { CompareRow, CompareView } from '../data/social-models';

interface Story {
  key: string;
  big: string;
  small: string;
  bg: string;
  img?: string | null;
  link?: unknown[];
}

/**
 * Jij vs X (prototype compare.html): match, overlap, who's milder, then story cards (ruzie,
 * samen fan, strenger / milder, tip). Without a username: everyone you share a group with, by
 * match. Under 80 % filled in on either side the numbers grey out with a nudge (`behind`).
 */
@Component({
  selector: 'app-compare-page',
  imports: [RouterLink, TranslocoDirective, HlmButtonImports, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t; prefix: 'social.compare'" class="max-w-6xl px-4 py-6 lg:px-8">
      <h1 class="h-display text-4xl lg:text-5xl">{{ t('title') }}</h1>

      @if (username(); as u) {
        @if (view(); as v) {
          <div class="mt-4 flex flex-wrap items-center gap-3">
            @if (auth.me(); as me) {
              <app-avatar [initials]="me.initials" [seed]="me.id" [color]="me.color" [size]="40" />
            }
            <b>{{ t('you') }}</b>
            <span class="text-muted-foreground">vs</span>
            <select
              class="input w-auto!"
              [attr.aria-label]="t('pick')"
              [value]="u"
              (change)="pick($any($event.target).value)"
            >
              @for (r of rows(); track r.user.id) {
                <option [value]="r.user.username" [selected]="r.user.username === u">
                  {{ r.user.displayName }}
                </option>
              }
            </select>
            <app-avatar
              [initials]="v.user.initials"
              [seed]="v.user.id"
              [color]="v.user.color"
              [size]="40"
            />
            <a class="link ml-auto text-sm" [routerLink]="['/profiel', v.user.username]">{{
              t('profile', { name: first(v.user.displayName) })
            }}</a>
          </div>

          <div
            class="mt-5 grid grid-cols-3 gap-3 text-center"
            [class.opacity-50]="v.behind"
            [class.grayscale]="v.behind"
            data-testid="compare-tiles"
          >
            <div class="card p-4">
              <div class="label">{{ t('overlap') }}</div>
              <div class="h-display num text-5xl">
                {{ (v.match.pct ?? null) !== null ? v.match.pct + '%' : '?' }}
              </div>
              <div class="text-muted-foreground text-xs">{{ t('match') }}</div>
            </div>
            <div class="card p-4">
              <div class="label">{{ t('together') }}</div>
              <div class="h-display num text-5xl">{{ v.match.n }}</div>
              <div class="text-muted-foreground text-xs">{{ t('togetherText') }}</div>
            </div>
            <div class="card p-4">
              <div class="label">{{ t('diff') }}</div>
              @if (v.milder; as m) {
                <div class="h-display num text-5xl">{{ format(abs(m.delta)) }}</div>
                <div class="text-muted-foreground text-xs">
                  {{
                    m.delta < 0
                      ? t('stricter', { name: first(v.user.displayName) })
                      : t('milder', { name: first(v.user.displayName) })
                  }}
                </div>
              } @else {
                <div class="h-display num text-5xl">?</div>
              }
            </div>
          </div>

          @if (v.behind) {
            <div
              class="card mt-3 flex flex-wrap items-center gap-3 border-l-4 border-l-primary p-3 text-sm"
              data-testid="compare-behind"
            >
              <span class="min-w-48 flex-1">{{ t('behind') }}</span>
              <a hlmBtn size="sm" routerLink="/openstaand">{{ t('fillIn') }}</a>
            </div>
          }

          <div
            class="-mx-4 mt-6 flex snap-x gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:px-0"
            data-testid="compare-stories"
          >
            @for (c of stories(); track c.key; let i = $index) {
              <a
                class="relative block aspect-[9/16] w-64 shrink-0 snap-start overflow-hidden rounded-card"
                [style.background]="'linear-gradient(160deg, ' + c.bg + ', var(--background))'"
                [routerLink]="c.link ?? null"
                data-testid="compare-story"
              >
                @if (c.img) {
                  <img
                    class="absolute inset-0 h-full w-full object-cover opacity-35"
                    [src]="c.img"
                    alt=""
                  />
                }
                <span class="relative flex h-full flex-col justify-end p-5 text-white">
                  <span class="label text-white/70!">{{ i + 1 }} / {{ stories().length }}</span>
                  <span class="h-display mt-1 text-3xl leading-tight">{{ c.big }}</span>
                  <span class="mt-2 text-sm text-white/80">{{ c.small }}</span>
                </span>
              </a>
            }
          </div>
        } @else if (pending()) {
          <div class="skeleton mt-6 h-80"></div>
        }
      } @else {
        <p class="text-muted-foreground mt-1 text-sm">{{ t('intro') }}</p>
        <div class="mt-5 max-w-xl divide-y" data-testid="compare-list">
          @for (r of rows(); track r.user.id) {
            <a
              class="flex items-center gap-3 py-3"
              [routerLink]="['/vergelijken', r.user.username]"
            >
              <app-avatar
                [initials]="r.user.initials"
                [seed]="r.user.id"
                [color]="r.user.color"
                [size]="32"
              />
              <span class="min-w-0 flex-1">
                <span class="block font-semibold">{{ r.user.displayName }}</span>
                <span class="text-muted-foreground block text-xs">{{
                  t('rowText', { n: r.n })
                }}</span>
              </span>
              <span class="h-display num text-2xl">{{
                (r.match ?? null) !== null ? r.match + '%' : '–'
              }}</span>
            </a>
          } @empty {
            @if (!listPending()) {
              <p class="text-muted-foreground py-6 text-sm">{{ t('nobody') }}</p>
            }
          }
        </div>
      }
    </div>
  `,
})
export class ComparePage {
  readonly username = input<string>();

  private readonly api = inject(SocialApi);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  protected readonly auth = inject(Auth);

  protected readonly list = resource({ loader: () => this.api.compareList() });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly firstList = preloadedFor(() => this.api.compareListCall());
  protected readonly rows = computed<CompareRow[]>(
    () => valueOr(this.list, null as CompareRow[] | null) ?? this.firstList() ?? [],
  );
  protected readonly res = resource({
    params: () => this.username(),
    loader: ({ params }) => this.api.compare(params),
  });
  private readonly firstView = preloadedFor(() => {
    const username = this.username();
    return username ? this.api.compareCall(username) : null;
  });
  protected readonly view = computed<CompareView | null>(
    () => valueOr(this.res, null) ?? this.firstView() ?? null,
  );
  /** Still waiting with nothing preloaded: the skeleton. */
  protected readonly pending = computed(() => this.res.isLoading() && !this.firstView());
  protected readonly listPending = computed(() => this.list.isLoading() && !this.firstList());

  protected readonly stories = computed<Story[]>(() => {
    const v = this.view();
    if (!v) return [];
    const t = (key: string, params: Record<string, unknown> = {}) =>
      this.transloco.translate(`social.compare.story.${key}`, params);
    const name = this.first(v.user.displayName);
    const img = (poster?: string | null) => (poster ? `${TMDB}w500${poster}` : null);
    const out: Story[] = [
      {
        key: 'match',
        big: t('match', { pct: v.match?.pct ?? '?' }),
        small: t('matchText', { n: v.match?.n ?? 0 }),
        bg: 'var(--primary)',
      },
    ];
    const fight = v.fights[0];
    if (fight) {
      out.push({
        key: 'fight',
        big: t('fight', { title: fight.title.title }),
        small: t('scores', { you: formatScore(fight.you), name, them: formatScore(fight.them) }),
        bg: '#7a1f2b',
        img: img(fight.title.poster),
        link: ['/film', fight.title.id],
      });
    }
    const fan = v.bothFans[0];
    if (fan) {
      out.push({
        key: 'fan',
        big: t('fan', { title: fan.title.title }),
        small: t('scores', { you: formatScore(fan.you), name, them: formatScore(fan.them) }),
        bg: '#1f6b4a',
        img: img(fan.title.poster),
        link: ['/film', fan.title.id],
      });
    }
    if (v.milder) {
      out.push({
        key: 'milder',
        big: v.milder.delta < 0 ? t('stricter', { name }) : t('milder', { name }),
        small: t('milderText', { d: formatScore(Math.abs(v.milder.delta)) }),
        bg: '#3b3b8f',
      });
    }
    const tip = v.tips[0];
    if (tip) {
      out.push({
        key: 'tip',
        big: t('tip', { name, title: tip.title.title }),
        small: t('tipText', { name, s: formatScore(tip.them), more: v.tips.length - 1 }),
        bg: '#8a5a12',
        img: img(tip.title.poster),
        link: ['/film', tip.title.id],
      });
    }
    return out;
  });

  protected first(name: string): string {
    return name.split(' ')[0];
  }

  protected format(n: number): string {
    return formatScore(n);
  }

  protected abs(n: number): number {
    return Math.abs(n);
  }

  protected pick(username: string): void {
    void this.router.navigate(['/vergelijken', username]);
  }
}

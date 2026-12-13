import { ChangeDetectionStrategy, Component, inject, linkedSignal, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { getUpNext } from '../../core/api/fn/series/get-up-next';
import { Auth } from '../../core/auth/auth';
import { preloadedFor } from '../../core/preload';
import { TMDB } from '../../films/list/cells';
import { CheckinSheet } from '../checkin/checkin-sheet';
import { Checkin } from '../checkin/checkin';
import { epCode } from '../calc/series-display';
import { SeriesApi } from '../data/series-api';
import type { UpNextItem } from '../data/series-models';
import { ShowStore } from '../data/show-store';
import { seriesScope } from '../series-scope';

/**
 * Up next on the dashboard: per watching show (and running rewatch) the first aired episode you
 * haven't seen, last watched first. "SxEy gezien" checks in right here and moves the card on.
 */
@Component({
  selector: 'app-up-next',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports, CheckinSheet],
  providers: [seriesScope, provideIcons({ lucideCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (auth.can('shows')) {
      <section *transloco="let t; prefix: 'series.upNext'" data-testid="up-next">
        <div class="mb-3 flex items-end justify-between">
          <h2 class="h-display text-2xl">{{ t('title') }}</h2>
          <a routerLink="/series" class="label">{{ t('all') }}</a>
        </div>
        @if (list.isLoading() && !first() && !items().length) {
          <div class="flex gap-3 overflow-hidden">
            @for (i of [1, 2, 3]; track i) {
              <div class="skeleton aspect-video w-56 shrink-0"></div>
            }
          </div>
        } @else if (!items().length) {
          <div class="card p-5 text-center">
            <div class="text-3xl">📺</div>
            <div class="mt-1 font-semibold">{{ t('nothing') }}</div>
            <p class="text-muted-foreground text-sm">{{ t('nothingText') }}</p>
            <a hlmBtn routerLink="/series" class="mt-3">{{ t('toSeries') }}</a>
          </div>
        } @else {
          <div class="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
            @for (x of items(); track x.show.id + ':' + (x.run ?? 0)) {
              <div class="w-56 shrink-0" data-testid="up-next-card">
                <a
                  [routerLink]="['/series', x.show.id]"
                  class="bg-secondary relative block aspect-video overflow-hidden rounded-ui"
                >
                  @if (x.show.backdrop ?? x.show.poster; as img) {
                    <img class="h-full w-full object-cover" [src]="tmdb + 'w500' + img" alt="" />
                  }
                  <span
                    class="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent"
                  ></span>
                  <span class="absolute right-2 bottom-2 left-2 text-white">
                    <span class="block truncate text-sm font-semibold">{{ x.show.title }}</span>
                    <span class="num block text-[11px] text-white/70"
                      >{{ x.run ? '↻ ' + t('rewatch') + ' · ' : '' }}{{ code(x) }}
                      @if (x.behind) {
                        · {{ t('toGo', { n: x.behind }) }}
                      }
                    </span>
                  </span>
                </a>
                <button hlmBtn size="sm" type="button" class="mt-1.5 w-full" (click)="checkIn(x)">
                  <ng-icon name="lucideCheck" size="12" /> {{ t('seen', { code: code(x) }) }}
                </button>
              </div>
            }
          </div>
        }
      </section>
      <app-checkin-sheet />
    }
  `,
})
export class UpNext {
  protected readonly auth = inject(Auth);
  private readonly api = inject(SeriesApi);
  private readonly checkin = inject(Checkin);
  private readonly store = inject(ShowStore);
  protected readonly tmdb = TMDB;

  protected readonly list = resource({
    params: () => (this.auth.can('shows') ? true : undefined),
    loader: () => this.api.upNext(),
  });
  /** What the home route preloaded (core/preload.ts), for the first render. */
  protected readonly first = preloadedFor(() => [getUpNext, {}] as const);
  protected readonly items = linkedSignal<UpNextItem[]>(() =>
    this.list.hasValue() ? (this.list.value() ?? []) : (this.first() ?? []),
  );

  protected code(x: UpNextItem): string {
    return epCode(x.ep);
  }

  /** Marks it seen right away: the card moves on to the next episode (or leaves), undo puts it back. */
  protected async checkIn(x: UpNextItem): Promise<void> {
    const before = this.items();
    const result = await this.checkin.open({
      show: { id: x.show.id, title: x.show.title, poster: x.show.poster },
      ep: x.ep,
      run: x.run != null,
      onUndo: () => this.items.set(before),
    });
    const next = result.upNext ?? (x.run != null ? result.progress.next : null);
    this.items.update((list) =>
      list.flatMap((item) => {
        if (item !== x) return [item];
        return next ? [{ ...item, ep: next, behind: Math.max(0, item.behind - 1) }] : [];
      }),
    );
    if (x.run == null) {
      this.store.patchProgress(x.show.id, result.progress);
    }
    this.store.stale();
  }
}

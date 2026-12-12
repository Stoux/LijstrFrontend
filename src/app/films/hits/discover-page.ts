import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { discoverFilms } from '../../core/api/fn/films/discover-films';
import type { TitleHit } from '../../core/api/models';
import { apiContext } from '../../core/http/api-context';
import { valueOr } from '../../core/resource';
import { HitCard } from './hit-views';

export const SHELVES = ['trending', 'popular', 'upcoming', 'top'] as const;
export type Shelf = (typeof SHELVES)[number];

interface ShelfView {
  key: Shelf;
  items: TitleHit[];
}

/** How many a shelf shows before "Alles". */
const SHELF_SIZE = 12;

/**
 * Ontdek: TMDB shelves (trending, popular, upcoming, top) with Verwacht on what we know and a
 * one-tap add to the group list. "Alles" opens one shelf as a grid (`?shelf=`).
 */
@Component({
  selector: 'app-discover-page',
  imports: [RouterLink, TranslocoDirective, HitCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'films.discover'" class="px-4 pt-4 pb-12 lg:px-8 lg:pt-8">
      <div class="flex items-end gap-3">
        <h1 class="h-display flex-1 text-4xl lg:text-5xl">
          {{ full() ? t('shelf.' + full()) : t('title') }}
        </h1>
        @if (full()) {
          <a class="label" routerLink="/ontdek">← {{ t('back') }}</a>
        }
      </div>

      @if (shelves.isLoading()) {
        <div class="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6" aria-busy="true">
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <div class="skeleton aspect-[2/3]"></div>
          }
        </div>
      } @else if (tmdbOff()) {
        <p class="text-muted-foreground py-10 text-center text-sm" role="alert">{{ t('off') }}</p>
      } @else if (shelves.error()) {
        <p class="text-muted-foreground py-10 text-center text-sm" role="alert">
          {{ t('failed') }}
        </p>
      } @else if (full(); as key) {
        <p class="text-muted-foreground mt-1 text-xs">{{ t('sub.' + key) }}</p>
        <div
          class="mt-4 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8"
          data-testid="shelf-grid"
        >
          @for (h of itemsOf(key); track h.id ?? 't' + h.tmdbId) {
            <app-hit-card [hit]="h" />
          }
        </div>
      } @else {
        @for (s of views(); track s.key) {
          <section class="mt-8" [attr.data-testid]="'shelf-' + s.key">
            <div class="mb-2 flex items-end justify-between gap-3">
              <div class="min-w-0">
                <h2 class="h-display text-2xl">{{ t('shelf.' + s.key) }}</h2>
                <div class="text-muted-foreground text-xs">{{ t('sub.' + s.key) }}</div>
              </div>
              @if (s.items.length > shelfSize) {
                <a class="label shrink-0" routerLink="/ontdek" [queryParams]="{ shelf: s.key }">
                  {{ t('all', { n: s.items.length }) }}
                </a>
              }
            </div>
            <div
              class="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:scroll-px-0 lg:px-0"
            >
              @for (h of s.items.slice(0, shelfSize); track h.id ?? 't' + h.tmdbId) {
                <app-hit-card class="w-28 shrink-0 snap-start lg:w-36" [hit]="h" />
              }
            </div>
          </section>
        }
      }
    </div>
  `,
})
export class DiscoverPage {
  readonly shelf = input<string>();

  private readonly api = inject(Api);
  protected readonly shelfSize = SHELF_SIZE;

  protected readonly full = computed<Shelf | null>(() => {
    const s = this.shelf();
    return (SHELVES as readonly string[]).includes(s ?? '') ? (s as Shelf) : null;
  });

  protected readonly shelves = resource({
    loader: async () => {
      const lists = await Promise.all(
        SHELVES.map((shelf) =>
          this.api.invoke(
            discoverFilms,
            { shelf },
            apiContext({ inline: ['service_unavailable'] }),
          ),
        ),
      );
      return Object.fromEntries(SHELVES.map((s, i) => [s, lists[i]])) as Record<Shelf, TitleHit[]>;
    },
  });

  protected readonly views = computed<ShelfView[]>(() => {
    const data = valueOr(this.shelves, null);
    return data
      ? SHELVES.map((key) => ({ key, items: data[key] })).filter((s) => s.items.length)
      : [];
  });

  protected readonly tmdbOff = computed(() => {
    const error = this.shelves.error();
    // a resource may wrap what the loader threw
    const http = error instanceof HttpErrorResponse ? error : error?.cause;
    return http instanceof HttpErrorResponse && http.status === 503;
  });

  protected itemsOf(key: Shelf): TitleHit[] {
    return valueOr(this.shelves, null)?.[key] ?? [];
  }
}

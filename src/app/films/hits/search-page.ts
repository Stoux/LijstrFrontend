import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  viewChild,
  inject,
  input,
  linkedSignal,
  resource,
} from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSearch } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { search } from '../../core/api/fn/films/search';
import type { SearchResult } from '../../core/api/models';
import { valueOr } from '../../core/resource';
import { HitRow } from './hit-views';

const MIN_QUERY = 2;
const DEBOUNCE_MS = 250;

/**
 * Search: our own catalog first (instant, typo tolerant), TMDB fills in what we don't have. The
 * query lives in the URL (`?q=`), so back and shared links land on the same results.
 */
@Component({
  selector: 'app-search-page',
  imports: [NgIcon, TranslocoDirective, HitRow],
  providers: [provideIcons({ lucideSearch })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      *transloco="let t; prefix: 'films.search'"
      class="mx-auto max-w-3xl px-4 pt-4 pb-12 lg:px-8 lg:pt-8"
    >
      <h1 class="sr-only">{{ t('label') }}</h1>
      <label
        class="focus-within:border-primary flex items-center gap-3 rounded-ui border-2 px-4 py-3"
      >
        <ng-icon name="lucideSearch" size="18" class="text-muted-foreground" />
        <input
          #box
          type="search"
          class="min-w-0 flex-1 bg-transparent text-lg outline-none"
          [placeholder]="t('placeholder')"
          [attr.aria-label]="t('label')"
          [value]="query()"
          (input)="type(box.value)"
        />
      </label>
      <div class="mt-3 flex items-center gap-5 border-b">
        <span class="tab tab-on">{{ t('films') }}</span>
        <span class="text-muted-foreground ml-auto text-[11px]">{{ t('via') }}</span>
      </div>

      @if (query().trim().length < minQuery) {
        <p class="text-muted-foreground py-10 text-center text-sm">{{ t('hint') }}</p>
      } @else if (results.isLoading() && !hasResults()) {
        <div class="mt-4 space-y-2" aria-busy="true">
          @for (i of [1, 2, 3]; track i) {
            <div class="skeleton h-16"></div>
          }
        </div>
      } @else if (results.error()) {
        <p class="text-muted-foreground py-10 text-center text-sm" role="alert">
          {{ t('failed') }}
        </p>
      } @else {
        @if (data().local.length) {
          <section class="mt-5" data-testid="local-hits">
            <h2 class="label">{{ t('local') }}</h2>
            <div class="divide-y">
              @for (h of data().local; track h.id) {
                <app-hit-row [hit]="h" />
              }
            </div>
          </section>
        }
        @if (data().tmdb.length) {
          <section class="mt-6" data-testid="tmdb-hits">
            <h2 class="label">{{ t('tmdb') }}</h2>
            <div class="divide-y">
              @for (h of data().tmdb; track h.tmdbId) {
                <app-hit-row [hit]="h" />
              }
            </div>
          </section>
        }
        @if (!hasResults()) {
          <p class="text-muted-foreground py-10 text-center text-sm" data-testid="no-hits">
            {{ t('none', { q: query() }) }}
          </p>
        }
      }
    </div>
  `,
})
export class SearchPage {
  readonly q = input<string>();

  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly minQuery = MIN_QUERY;

  protected readonly query = linkedSignal(() => this.q() ?? '');
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  constructor() {
    // you came here to type: focus the box (the page's one job), without the autofocus attribute
    afterNextRender(() => this.box()?.nativeElement.focus());
  }

  protected readonly results = resource({
    params: () => {
      const q = (this.q() ?? '').trim();
      return q.length >= MIN_QUERY ? q : undefined;
    },
    loader: ({ params }) => this.api.invoke(search, { q: params, kind: 'movie' }),
  });
  protected readonly data = computed(() =>
    valueOr(this.results, { local: [], tmdb: [] } as SearchResult),
  );
  protected readonly hasResults = computed(
    () => this.data().local.length + this.data().tmdb.length > 0,
  );

  /** Typing updates the box at once and the URL (and so the search) after a pause. */
  protected type(value: string): void {
    this.query.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.router.navigate([], {
        queryParams: { q: value.trim() || null },
        replaceUrl: true,
      });
    }, DEBOUNCE_MS);
  }
}

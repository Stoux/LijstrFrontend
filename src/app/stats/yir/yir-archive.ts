import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { myYirYears } from '../../core/api/fn/stats/my-yir-years';
import { Preload, preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';

/** Every year with a Year in Review, newest first, the old-Lijstr years included. */
@Component({
  selector: 'app-yir-archive',
  imports: [TranslocoDirective, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'stats.yir'" class="max-w-4xl px-4 py-6 lg:px-8">
      <div class="label">Year in Review</div>
      <h1 class="h-display mb-5 text-4xl">{{ t('archive.title') }}</h1>
      @if (years.isLoading() && !first()) {
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true">
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="skeleton aspect-[3/4]"></div>
          }
        </div>
      } @else {
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" data-testid="yir-years">
          @for (y of list(); track y.year) {
            <a
              class="card relative flex aspect-[3/4] flex-col justify-end overflow-hidden p-4"
              [routerLink]="['/jaar', y.year]"
              [style.background]="bg(y.year)"
            >
              <div class="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent"></div>
              <div class="h-display relative text-4xl text-white">{{ y.year }}</div>
              <div class="relative text-xs text-white/70">{{ t('archive.' + y.state) }}</div>
            </a>
          } @empty {
            <p class="text-muted-foreground col-span-full text-sm">{{ t('none.text') }}</p>
          }
        </div>
        <p class="text-muted-foreground mt-4 text-xs">{{ t('archive.note') }}</p>
      }
    </div>
  `,
})
export class YirArchive {
  private readonly preload = inject(Preload);
  protected readonly years = resource({ loader: () => this.preload.take(myYirYears, {}) });
  /** What the route preloaded (core/preload.ts), for the first render. */
  protected readonly first = preloadedFor(() => [myYirYears, {}] as const);
  protected readonly list = computed(() => valueOr(this.years, null) ?? this.first() ?? []);

  /** A colour per year, from the story palette, so the grid isn't one flat block. */
  protected bg(year: number): string {
    const palette = ['#7a1f2b', '#1f3b6b', '#1f5b4a', '#2b2b5f', '#6b4a1f', '#4a1f5b'];
    return palette[year % palette.length];
  }
}

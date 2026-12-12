import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTv } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { getProfileShows } from '../../core/api/fn/series/get-profile-shows';
import { Auth } from '../../core/auth/auth';
import { TMDB } from '../../films/list/cells';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import { progressLine } from '../calc/series-display';
import { type ProfileShow, type ProfileShowsView, opProgress } from '../data/series-models';
import { seriesScope } from '../series-scope';

const GRID = 60;

/**
 * The series part of a profile (prototype profile.html): tiles, "Nu aan het kijken" and every
 * show they started, last watched first, with their score and how far they are.
 */
@Component({
  selector: 'app-profile-shows',
  imports: [RouterLink, NgIcon, TranslocoDirective],
  providers: [seriesScope, provideIcons({ lucideTv })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (auth.can('shows') && view(); as v) {
      <section *transloco="let t; prefix: 'series.profile'" data-testid="profile-shows">
        <h2 class="h-display text-2xl">{{ t('title') }}</h2>
        <div class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          @for (k of tiles(); track k.key) {
            <div class="card p-3">
              <div class="label">{{ t('tile.' + k.key) }}</div>
              <div class="h-display num text-3xl">{{ k.value }}</div>
            </div>
          }
        </div>

        @if (watching().length) {
          <div class="label mt-5 mb-2">{{ t('watching') }}</div>
          <div class="-mx-4 flex gap-3 overflow-x-auto px-4 lg:mx-0 lg:px-0">
            @for (s of watching(); track s.id) {
              <a
                [routerLink]="['/series', s.id]"
                class="flex w-64 shrink-0 items-center gap-3"
                data-testid="profile-watching"
              >
                @if (s.poster) {
                  <img class="w-11 rounded-ui" [src]="tmdb + 'w92' + s.poster" alt="" />
                } @else {
                  <span class="bg-secondary aspect-[2/3] w-11 rounded-ui"></span>
                }
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-semibold">{{ s.title }}</span>
                  <span class="text-muted-foreground block text-xs">{{ s.op.t }}</span>
                  <span class="bg-secondary mt-1.5 block h-1 overflow-hidden rounded-full">
                    <span class="bg-primary block h-full" [style.width.%]="s.op.pct"></span>
                  </span>
                </span>
              </a>
            }
          </div>
        }

        @if (v.shows.length) {
          <div class="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">
            @for (s of v.shows.slice(0, shown()); track s.id) {
              <a
                [routerLink]="['/series', s.id]"
                [attr.title]="s.title + (s.year ? ' (' + s.year + ')' : '')"
                data-testid="profile-show"
              >
                <span class="relative block">
                  @if (s.poster) {
                    <img
                      class="aspect-[2/3] w-full rounded-ui object-cover"
                      [src]="tmdb + 'w185' + s.poster"
                      alt=""
                      loading="lazy"
                    />
                  } @else {
                    <span
                      class="bg-secondary grid aspect-[2/3] place-items-center rounded-ui p-2 text-center text-xs"
                      >{{ s.title }}</span
                    >
                  }
                  @if (s.op.s; as score) {
                    <span
                      class="num absolute top-1 right-1 rounded bg-black/70 px-1.5 text-xs font-bold"
                      [class.italic]="!s.op.sx"
                      [style.color]="color(score)"
                      >{{ format(score) }}</span
                    >
                  }
                  <span
                    class="absolute bottom-1 left-1 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 text-[10px] text-white"
                    ><ng-icon name="lucideTv" size="10" />{{ progressText(s) }}</span
                  >
                </span>
              </a>
            }
          </div>
          @if (shown() < v.shows.length) {
            <div class="mt-4 text-center">
              <button type="button" class="chip" (click)="shown.set(shown() + 60)">
                {{ t('more', { n: v.shows.length - shown() }) }}
              </button>
            </div>
          }
        } @else {
          <p class="text-muted-foreground mt-3 text-sm">{{ t('none') }}</p>
        }
      </section>
    }
  `,
})
export class ProfileShows {
  readonly username = input.required<string>();

  protected readonly auth = inject(Auth);
  private readonly api = inject(Api);
  protected readonly tmdb = TMDB;
  protected readonly shown = signal(GRID);

  private readonly res = resource({
    params: () => (this.auth.can('shows') ? { username: this.username() } : undefined),
    loader: ({ params }) => this.api.invoke(getProfileShows, params),
  });
  protected readonly view = computed<ProfileShowsView | null>(() =>
    this.res.hasValue() ? (this.res.value() ?? null) : null,
  );
  protected readonly tiles = computed(() => {
    const s = this.view()?.stats;
    if (!s) return [];
    return [
      { key: 'shows', value: s.shows },
      { key: 'episodes', value: s.episodes.toLocaleString('nl-NL') },
      { key: 'finished', value: s.finished },
      { key: 'avg', value: formatScore(s.avg) },
    ];
  });
  protected readonly watching = computed(() =>
    (this.view()?.shows ?? []).filter((s) => s.op.st === 'watching').slice(0, 4),
  );

  protected format(s: number | null | undefined): string {
    return formatScore(s);
  }

  protected color(s: number | null | undefined): string | null {
    return scoreColor(s);
  }

  protected progressText(s: ProfileShow): string {
    const line = progressLine(opProgress(s.op));
    return line.key === 'done' ? '✓' : 'text' in line ? line.text : '';
  }
}

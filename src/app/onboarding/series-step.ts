import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  resource,
  signal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck } from '@ng-icons/lucide';
import { Api } from '../core/api/api';
import { ensureTitle } from '../core/api/fn/films/ensure-title';
import { search } from '../core/api/fn/films/search';
import { getShowSnapshot } from '../core/api/fn/series/get-show-snapshot';
import { getShow } from '../core/api/fn/series/get-show';
import type { ShowDetail } from '../core/api/models';
import { CurrentGroup } from '../core/auth/current-group';
import { apiContext } from '../core/http/api-context';
import { valueOr } from '../core/resource';
import { EntryModal } from '../series/entry/entry-modal';
import { TMDB } from '../shared/ui/tmdb';

const SHOWN = 16;

interface Tile {
  /** Lijstr id, or null for a TMDB hit not in the catalog yet. */
  id: number | null;
  tmdbId: number | null;
  title: string;
  poster: string | null;
}

/**
 * "Wat kijk je nu?": the group's most followed shows plus search; a tap opens the series entry
 * flow ("hoe ver ben je", everything before counts as seen without a score). Trakt / IMDb import
 * isn't in the API yet, so those cards from the prototype wait.
 */
@Component({
  selector: 'app-series-step',
  imports: [TranslocoDirective, NgIcon, EntryModal],
  providers: [provideIcons({ lucideCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section *transloco="let t; prefix: 'onboarding.series'" data-testid="onb-series">
      <h1 class="h-display text-4xl">{{ t('title') }}</h1>
      <p class="text-muted-foreground mt-2 max-w-2xl">{{ t('text') }}</p>

      <div class="mt-6 flex flex-wrap items-center gap-3">
        <div class="label flex-1">{{ t('now') }}</div>
        <input
          class="input w-64! py-1.5! text-sm!"
          type="search"
          [placeholder]="t('search')"
          [attr.aria-label]="t('search')"
          [value]="query()"
          (input)="query.set($any($event.target).value)"
        />
      </div>
      <div class="mt-3 grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-8">
        @for (s of tiles(); track s.id ?? 't' + s.tmdbId) {
          <button
            type="button"
            class="relative text-left"
            [attr.aria-label]="s.title"
            [disabled]="opening()"
            (click)="open(s)"
            data-testid="onb-show"
          >
            @if (s.poster) {
              <img
                class="aspect-[2/3] w-full rounded-ui object-cover"
                [class.ring-2]="isDone(s)"
                [class.ring-primary]="isDone(s)"
                [src]="tmdb + 'w185' + s.poster"
                alt=""
              />
            } @else {
              <div
                class="bg-surface-2 grid aspect-[2/3] w-full place-items-center rounded-ui p-1 text-center text-[11px]"
                [class.ring-2]="isDone(s)"
                [class.ring-primary]="isDone(s)"
              >
                {{ s.title }}
              </div>
            }
            @if (isDone(s)) {
              <span
                class="bg-primary text-primary-foreground absolute top-1 right-1 grid size-5 place-items-center rounded-full"
              >
                <ng-icon name="lucideCheck" size="11" />
              </span>
            }
          </button>
        }
      </div>
      <p class="text-muted-foreground mt-3 text-xs">
        @if (done().size) {
          {{ t('added', { n: done().size }) }} ·
        }
        {{ t('hint') }}
      </p>
    </section>

    @if (detail(); as d) {
      <app-entry-modal
        [show]="d.title"
        [seasonInfo]="d.seasons"
        [running]="d.status === 'returning'"
        answer="yes"
        (saved)="saved(d.title.id)"
        (closed)="detail.set(null)"
      />
    }
  `,
})
export class SeriesStep {
  private readonly api = inject(Api);
  private readonly group = inject(CurrentGroup);
  protected readonly tmdb = TMDB;

  /** How many shows you set (the parent's end screen). */
  readonly countChange = output<number>();

  protected readonly query = signal('');
  protected readonly detail = signal<ShowDetail | null>(null);
  protected readonly opening = signal(false);
  protected readonly done = signal<ReadonlySet<number>>(new Set());

  private readonly popular = resource({
    params: () => this.group.slug() ?? undefined,
    loader: ({ params }) =>
      this.api.invoke(getShowSnapshot, { slug: params }, apiContext({ quiet: true })),
  });
  private readonly hits = resource({
    params: () => (this.query().trim().length >= 2 ? this.query().trim() : undefined),
    loader: async ({ params, abortSignal }) => {
      await new Promise((resolve) => setTimeout(resolve, 250));
      if (abortSignal.aborted) return null;
      return this.api.invoke(search, { q: params, kind: 'show' }, apiContext({ quiet: true }));
    },
  });

  protected readonly tiles = computed<Tile[]>(() => {
    const result = this.query().trim().length >= 2 ? valueOr(this.hits, null) : null;
    if (result) {
      return [...result.local, ...result.tmdb]
        .filter((h) => h.kind === 'show' || h.kind === 'SHOW')
        .slice(0, SHOWN)
        .map((h) => ({
          id: h.id ?? null,
          tmdbId: h.tmdbId ?? null,
          title: h.title,
          poster: h.poster ?? null,
        }));
    }
    return (valueOr(this.popular, null)?.rows ?? [])
      .slice()
      .sort((a, b) => b.groupN - a.groupN)
      .slice(0, SHOWN)
      .map((r) => ({ id: r.id, tmdbId: null, title: r.title, poster: r.poster ?? null }));
  });

  protected isDone(tile: Tile): boolean {
    return tile.id !== null && this.done().has(tile.id);
  }

  protected async open(tile: Tile): Promise<void> {
    this.opening.set(true);
    try {
      const id =
        tile.id ??
        (
          await this.api.invoke(ensureTitle, {
            body: { kind: 'show', tmdbId: tile.tmdbId ?? 0 },
          })
        ).id;
      this.detail.set(await this.api.invoke(getShow, { id }));
    } finally {
      this.opening.set(false);
    }
  }

  protected saved(id: number): void {
    this.done.update((s) => new Set([...s, id]));
    this.countChange.emit(this.done().size);
    this.detail.set(null);
  }
}

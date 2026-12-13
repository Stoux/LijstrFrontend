import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { adminDiscardUnmatchedTitle } from '../core/api/fn/admin/admin-discard-unmatched-title';
import { adminListUnmatchedTitles } from '../core/api/fn/admin/admin-list-unmatched-titles';
import { adminResolveUnmatchedTitle } from '../core/api/fn/admin/admin-resolve-unmatched-title';
import { adminSkipUnmatchedTitle } from '../core/api/fn/admin/admin-skip-unmatched-title';
import { search } from '../core/api/fn/films/search';
import type { Candidate, UnmatchedTitle } from '../core/api/models';
import { apiContext } from '../core/http/api-context';
import { Notifier } from '../core/notify/notifier';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';
import { UNMATCHED_OPEN } from './admin.preload';

/** Old-Lijstr titles TMDB didn't match by itself: pick a candidate, search, skip or discard. */
@Component({
  selector: 'app-unmatched-section',
  imports: [TranslocoDirective, HlmButtonImports, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'key($event)' },
  template: `
    <section *transloco="let t; prefix: 'admin.unmatched'" data-testid="admin-unmatched">
      <div class="mb-3 flex flex-wrap items-center gap-3">
        <div class="flex-1 text-sm">
          <b class="num" data-testid="unmatched-left">{{ t('left', { n: open().length }) }}</b>
        </div>
        <div class="flex gap-1">
          <button
            type="button"
            class="chip py-1!"
            [class.chip-on]="!queue()"
            (click)="queue.set(false)"
          >
            {{ t('list') }}
          </button>
          <button
            type="button"
            class="chip py-1!"
            [class.chip-on]="queue()"
            (click)="queue.set(true)"
          >
            {{ t('queue') }}
          </button>
        </div>
      </div>
      <p class="text-muted-foreground mb-4 text-sm">{{ t('intro') }}</p>

      @if (!open().length && !pending()) {
        <div class="card p-6 text-center">
          <div class="text-3xl" aria-hidden="true">🎉</div>
          <div class="mt-1 font-semibold">{{ t('doneTitle') }}</div>
          <p class="text-muted-foreground text-sm">{{ t('doneText') }}</p>
        </div>
      } @else if (queue()) {
        @if (open()[0]; as x) {
          <div class="card max-w-xl p-5" data-testid="unmatched-queue">
            <div class="label">{{ t('label', { id: x.oldMovieId }) }}</div>
            <div class="h-display mt-1 text-3xl">{{ x.oldTitle }}</div>
            <div class="text-muted-foreground text-sm">{{ meta(x, t) }}</div>
            <div class="mt-4 grid grid-cols-3 gap-2">
              @for (c of picks(x); track c.tmdbId; let k = $index) {
                <button
                  type="button"
                  class="card hover:ring-primary relative p-2 text-left hover:ring-2"
                  (click)="resolve(x, c.tmdbId)"
                >
                  <span
                    class="bg-foreground text-background absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full text-[11px] font-semibold"
                    >{{ k + 1 }}</span
                  >
                  <div class="pr-5 text-xs font-semibold">{{ c.title }}</div>
                  <div class="text-muted-foreground text-[11px]">
                    {{ c.year }} · tmdb {{ c.tmdbId }}
                  </div>
                </button>
              }
            </div>
            <ng-container [ngTemplateOutlet]="finder" [ngTemplateOutletContext]="{ x, t }" />
            <div class="mt-4 flex flex-wrap items-center gap-2">
              <button hlmBtn size="sm" variant="secondary" type="button" (click)="skip(x)">
                {{ t('skip') }}
              </button>
              <button
                hlmBtn
                size="sm"
                variant="secondary"
                class="text-bad"
                type="button"
                (click)="discard(x)"
              >
                {{ t('discard') }}
              </button>
              <span class="text-muted-foreground ml-auto hidden text-xs sm:block">{{
                t('keys')
              }}</span>
            </div>
          </div>
        }
      } @else {
        @for (x of open(); track x.id) {
          <div class="card mb-3 p-4" data-testid="unmatched-item">
            <div class="flex flex-wrap items-center gap-3">
              <div class="min-w-0 flex-1 basis-full sm:basis-0">
                <div class="font-semibold">{{ x.oldTitle }}</div>
                <div class="text-muted-foreground text-xs">
                  {{ meta(x, t) }}
                  @if (x.skipped) {
                    · {{ t('skipped') }}
                  }
                </div>
              </div>
              <button hlmBtn size="sm" variant="ghost" type="button" (click)="skip(x)">
                {{ t('skip') }}
              </button>
              <button
                hlmBtn
                size="sm"
                variant="ghost"
                class="text-bad"
                type="button"
                (click)="discard(x)"
              >
                {{ t('discard') }}
              </button>
            </div>
            <div class="mt-3 flex gap-2 overflow-x-auto">
              @for (c of x.candidates; track c.tmdbId) {
                <button
                  type="button"
                  class="card hover:ring-primary w-36 shrink-0 p-2 text-left hover:ring-2"
                  (click)="resolve(x, c.tmdbId)"
                >
                  <div class="truncate text-xs font-semibold">{{ c.title }}</div>
                  <div class="text-muted-foreground text-[11px]">
                    {{ c.year }} · tmdb {{ c.tmdbId }}
                  </div>
                </button>
              }
            </div>
            <ng-container [ngTemplateOutlet]="finder" [ngTemplateOutletContext]="{ x, t }" />
          </div>
        }
      }

      <!-- search TMDB, or a pasted id -->
      <ng-template #finder let-x="x" let-t="t">
        <input
          class="input mt-3 text-sm!"
          [placeholder]="t('searchPlaceholder')"
          [attr.aria-label]="t('searchPlaceholder')"
          [value]="active() === x.id ? query() : ''"
          (focus)="active.set(x.id)"
          (input)="active.set(x.id); query.set($any($event.target).value)"
        />
        @if (active() === x.id) {
          @if (pastedId(); as id) {
            <button hlmBtn size="sm" class="mt-2" type="button" (click)="resolve(x, id)">
              {{ t('use', { id }) }}
            </button>
          } @else {
            <div class="mt-2 flex flex-wrap gap-2">
              @for (c of found(); track c.tmdbId) {
                <button type="button" class="chip" (click)="resolve(x, c.tmdbId)">
                  {{ c.title }}{{ c.year ? ' (' + c.year + ')' : '' }}
                </button>
              }
            </div>
          }
        }
      </ng-template>
    </section>
  `,
})
export class UnmatchedSection {
  private readonly api = inject(Api);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);

  protected readonly queue = signal(false);
  private readonly preload = inject(Preload);
  protected readonly list = resource({
    loader: () => this.preload.take(adminListUnmatchedTitles, UNMATCHED_OPEN),
  });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [adminListUnmatchedTitles, UNMATCHED_OPEN] as const);
  protected readonly pending = computed(() => this.list.isLoading() && !this.first());
  /** Still to do, oldest first (the API's order); skipped ones stay, at the back. */
  protected readonly open = computed(() => {
    const all = (valueOr(this.list, null) ?? this.first() ?? []).filter(
      (x) => !x.resolvedAt && !x.discarded,
    );
    return [...all.filter((x) => !x.skipped), ...all.filter((x) => x.skipped)];
  });

  /** Which item the search box belongs to. */
  protected readonly active = signal<number | null>(null);
  protected readonly query = signal('');
  protected readonly pastedId = computed(() => {
    const q = this.query().trim();
    return /^\d+$/.test(q) ? Number(q) : null;
  });
  private readonly searched = resource({
    params: () => {
      const q = this.query().trim();
      return q.length >= 2 && this.pastedId() === null ? q : undefined;
    },
    loader: async ({ params, abortSignal }) => {
      await new Promise((resolve) => setTimeout(resolve, 250));
      if (abortSignal.aborted) return null;
      return this.api.invoke(search, { q: params, kind: 'movie' }, apiContext({ quiet: true }));
    },
  });
  protected readonly found = computed<Candidate[]>(() =>
    (valueOr(this.searched, null)?.tmdb ?? [])
      .filter((h) => h.tmdbId)
      .slice(0, 6)
      .map((h) => ({ title: h.title, tmdbId: h.tmdbId ?? 0, year: h.year ?? null })),
  );

  protected meta(x: UnmatchedTitle, t: (key: string, params?: object) => string): string {
    return x.year
      ? t('meta', { id: x.oldMovieId, year: x.year, n: x.waiting })
      : t('metaNoYear', { id: x.oldMovieId, n: x.waiting });
  }

  protected picks(x: UnmatchedTitle): Candidate[] {
    return x.candidates.slice(0, 3);
  }

  protected async resolve(x: UnmatchedTitle, tmdbId: number): Promise<void> {
    const res = await this.api.invoke(adminResolveUnmatchedTitle, { id: x.id, body: { tmdbId } });
    this.replace(res.unmatched);
    this.query.set('');
    this.notifier.success(
      this.transloco.translate('admin.unmatched.resolved', {
        title: res.unmatched.resolvedTitle?.displayTitle ?? x.oldTitle,
        n: res.attached?.ratings ?? 0,
      }),
    );
  }

  protected async skip(x: UnmatchedTitle): Promise<void> {
    this.replace(
      await this.api.invoke(adminSkipUnmatchedTitle, { id: x.id, body: { skipped: true } }),
    );
  }

  protected async discard(x: UnmatchedTitle): Promise<void> {
    this.replace(await this.api.invoke(adminDiscardUnmatchedTitle, { id: x.id }));
  }

  protected key(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (!this.queue() || /INPUT|SELECT|TEXTAREA/.test(target?.tagName ?? '')) return;
    const x = this.open()[0];
    if (!x) return;
    const pick = this.picks(x)[Number(event.key) - 1];
    if (/^[1-3]$/.test(event.key) && pick) void this.resolve(x, pick.tmdbId);
    if (event.key === 's' || event.key === 'S') void this.skip(x);
  }

  private replace(row: UnmatchedTitle): void {
    // a skipped row moves to the back: put it at the end of the list
    this.list.update((list) => {
      const rest = (list ?? []).filter((x) => x.id !== row.id);
      return row.skipped ? [...rest, row] : [...rest, row].sort((a, b) => a.id - b.id);
    });
  }
}

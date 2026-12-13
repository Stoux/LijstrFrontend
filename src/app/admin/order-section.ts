import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { search } from '../core/api/fn/films/search';
import { getShow } from '../core/api/fn/series/get-show';
import { adminApproveEpisodeOrderSuggestion } from '../core/api/fn/shows/admin-approve-episode-order-suggestion';
import { adminListEpisodeOrderSuggestions } from '../core/api/fn/shows/admin-list-episode-order-suggestions';
import { adminRejectEpisodeOrderSuggestion } from '../core/api/fn/shows/admin-reject-episode-order-suggestion';
import { adminSetEpisodeOrder } from '../core/api/fn/shows/admin-set-episode-order';
import { listEpisodeGroups } from '../core/api/fn/shows/list-episode-groups';
import type { OrderSuggestionView, TitleHit } from '../core/api/models';
import { apiContext } from '../core/http/api-context';
import { Language } from '../core/i18n/i18n';
import { Notifier } from '../core/notify/notifier';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';
import { RelativeTimePipe } from '../shared/ui/relative-time.pipe';
import { TMDB } from '../shared/ui/tmdb';

/**
 * Episode order: the queue of users' suggestions (apply / reject), and setting a show's order
 * directly from TMDB's episode groups (DVD, absolute, anime), or back to air order.
 */
@Component({
  selector: 'app-order-section',
  imports: [TranslocoDirective, HlmButtonImports, RelativeTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t; prefix: 'admin.order'" class="max-w-3xl" data-testid="admin-order">
      <p class="text-muted-foreground mb-3 text-sm">{{ t('intro') }}</p>
      @for (s of list(); track s.id) {
        <div class="flex flex-wrap items-center gap-3 border-b py-3" data-testid="order-suggestion">
          @if (s.show?.posterPath; as p) {
            <img class="w-9 rounded" [src]="tmdb + 'w92' + p" alt="" />
          }
          <div class="min-w-0 flex-1">
            <div class="text-sm font-semibold">{{ s.show?.displayTitle }}</div>
            <div class="text-muted-foreground text-xs">
              {{
                t('from', {
                  current: s.currentOrder || t('airing'),
                  suggested: s.groupName ?? s.groupId,
                })
              }}
              @if (s.suggestedBy; as u) {
                · {{ t('by', { name: u.displayName }) }}
              }
              · {{ s.createdAt | relativeTime: lang() }}
            </div>
            @if (s.note) {
              <div class="mt-1 text-xs italic">“{{ s.note }}”</div>
            }
          </div>
          <button hlmBtn size="sm" variant="secondary" type="button" (click)="reject(s)">
            {{ t('reject') }}
          </button>
          <button hlmBtn size="sm" type="button" (click)="approve(s)">{{ t('approve') }}</button>
        </div>
      } @empty {
        @if (!suggestions.isLoading()) {
          <p class="text-muted-foreground text-sm">{{ t('none') }}</p>
        }
      }

      <div class="card mt-6 p-5" data-testid="order-picker">
        <h2 class="font-semibold">{{ t('perShow') }}</h2>
        <input
          class="input mt-3"
          type="search"
          [placeholder]="t('searchShow')"
          [attr.aria-label]="t('searchShow')"
          [value]="query()"
          (input)="showId.set(null); query.set($any($event.target).value)"
        />
        @if (!showId()) {
          <div class="mt-2 flex flex-wrap gap-2">
            @for (h of hits(); track h.id) {
              <button type="button" class="chip" (click)="pick(h)">
                {{ h.title }}{{ h.year ? ' (' + h.year + ')' : '' }}
              </button>
            }
          </div>
        } @else {
          @if (show(); as s) {
            <div class="mt-3 flex flex-wrap items-center gap-3">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-semibold">{{ s.title.title }}</div>
                <div class="text-muted-foreground text-xs">
                  {{ t('current', { order: s.order || t('airing') }) }}
                </div>
              </div>
              <select
                class="input w-auto! max-w-full py-1.5! text-sm!"
                [attr.aria-label]="t('order')"
                [value]="groupId()"
                (change)="groupId.set($any($event.target).value)"
              >
                <option value="">{{ t('airing') }}</option>
                @for (g of groups(); track g.id) {
                  <option [value]="g.id">
                    {{ t('group', { name: g.name, seasons: g.seasons, episodes: g.episodes }) }}
                  </option>
                }
              </select>
              <button hlmBtn size="sm" type="button" [disabled]="busy()" (click)="save()">
                {{ t('save') }}
              </button>
            </div>
            @if (!groups().length && !groupList.isLoading()) {
              <p class="text-muted-foreground mt-2 text-xs">{{ t('noGroups') }}</p>
            }
          }
        }
      </div>
    </section>
  `,
})
export class OrderSection {
  private readonly api = inject(Api);
  protected readonly lang = inject(Language).current;
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly tmdb = TMDB;

  private readonly preload = inject(Preload);
  protected readonly suggestions = resource({
    loader: () => this.preload.take(adminListEpisodeOrderSuggestions, {}),
  });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [adminListEpisodeOrderSuggestions, {}] as const);
  protected readonly list = computed(() => valueOr(this.suggestions, null) ?? this.first() ?? []);

  protected readonly query = signal('');
  protected readonly showId = signal<number | null>(null);
  protected readonly busy = signal(false);
  private readonly found = resource({
    params: () => (this.query().trim().length >= 2 ? this.query().trim() : undefined),
    loader: async ({ params, abortSignal }) => {
      await new Promise((resolve) => setTimeout(resolve, 250));
      if (abortSignal.aborted) return null;
      return this.api.invoke(search, { q: params, kind: 'show' }, apiContext({ quiet: true }));
    },
  });
  /** Shows already in Lijstr (only those have an order to set). */
  protected readonly hits = computed(() =>
    (valueOr(this.found, null)?.local ?? []).filter((h) => h.id).slice(0, 8),
  );
  private readonly detail = resource({
    params: () => this.showId() ?? undefined,
    loader: ({ params }) => this.api.invoke(getShow, { id: params }),
  });
  protected readonly show = computed(() => valueOr(this.detail, null));
  protected readonly groupList = resource({
    params: () => this.showId() ?? undefined,
    loader: ({ params }) => this.api.invoke(listEpisodeGroups, { id: params }),
  });
  protected readonly groups = computed(() => valueOr(this.groupList, []));
  /** The picked group; starts at the show's current one when it's in the list. */
  protected readonly groupId = linkedSignal(() => {
    const order = this.show()?.order ?? '';
    return this.groups().some((g) => g.id === order) ? order : '';
  });

  protected pick(hit: TitleHit): void {
    this.showId.set(hit.id ?? null);
    this.query.set(hit.title);
  }

  protected async save(): Promise<void> {
    const id = this.showId();
    if (!id) return;
    this.busy.set(true);
    try {
      await this.api.invoke(adminSetEpisodeOrder, {
        id,
        body: { groupId: this.groupId() || null },
      });
      this.notifier.success(
        this.transloco.translate('admin.order.approved', { title: this.show()?.title.title ?? '' }),
      );
      this.showId.set(null);
      this.query.set('');
    } finally {
      this.busy.set(false);
    }
  }

  protected async approve(s: OrderSuggestionView): Promise<void> {
    await this.api.invoke(adminApproveEpisodeOrderSuggestion, { id: s.id });
    this.drop(s);
    this.notifier.success(
      this.transloco.translate('admin.order.approved', { title: s.show?.displayTitle ?? '' }),
    );
  }

  protected async reject(s: OrderSuggestionView): Promise<void> {
    await this.api.invoke(adminRejectEpisodeOrderSuggestion, { id: s.id });
    this.drop(s);
  }

  private drop(s: OrderSuggestionView): void {
    this.suggestions.update((list) => list?.filter((x) => x.id !== s.id));
  }
}

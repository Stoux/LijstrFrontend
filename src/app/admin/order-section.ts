import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { adminApproveEpisodeOrderSuggestion } from '../core/api/fn/shows/admin-approve-episode-order-suggestion';
import { adminListEpisodeOrderSuggestions } from '../core/api/fn/shows/admin-list-episode-order-suggestions';
import { adminRejectEpisodeOrderSuggestion } from '../core/api/fn/shows/admin-reject-episode-order-suggestion';
import type { OrderSuggestionView } from '../core/api/models';
import { Notifier } from '../core/notify/notifier';
import { Language } from '../core/i18n/i18n';
import { valueOr } from '../core/resource';
import { RelativeTimePipe } from '../shared/ui/relative-time.pipe';
import { TMDB } from '../shared/ui/tmdb';

/** Users suggest another episode order on a show page; the admin applies or rejects it here. */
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
    </section>
  `,
})
export class OrderSection {
  private readonly api = inject(Api);
  protected readonly lang = inject(Language).current;
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly tmdb = TMDB;

  protected readonly suggestions = resource({
    loader: () => this.api.invoke(adminListEpisodeOrderSuggestions),
  });
  protected readonly list = computed(() => valueOr(this.suggestions, []));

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

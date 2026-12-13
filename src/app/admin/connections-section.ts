import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { adminConnections } from '../core/api/fn/admin/admin-connections';
import { Language } from '../core/i18n/i18n';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';
import { RelativeTimePipe } from '../shared/ui/relative-time.pipe';

/** Every server connection, read-only (healthy = an ok contact in the last 2 days). */
@Component({
  selector: 'app-connections-section',
  imports: [TranslocoDirective, RelativeTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t; prefix: 'admin.connections'" data-testid="admin-connections">
      <p class="text-muted-foreground mb-3 text-sm">{{ t('intro') }}</p>
      <div class="divide-y">
        @for (c of list(); track c.id) {
          <div class="flex flex-wrap items-center gap-3 py-3" data-testid="connection">
            <div class="min-w-0 flex-1">
              <div class="text-sm font-semibold">
                {{ c.name }} <span class="text-muted-foreground font-normal">· {{ c.kind }}</span>
              </div>
              <div class="text-muted-foreground text-xs">
                {{ t('owner', { name: users()[c.ownerId]?.displayName ?? '?' }) }} ·
                {{ t('access', { n: c.access }) }} · {{ t('mapped', { n: c.mappedAccounts }) }}
                @if (c.autoLog) {
                  · {{ t('autoLog') }}
                }
                @if (c.webhook) {
                  · {{ t('webhook') }}
                }
              </div>
            </div>
            <span class="text-muted-foreground text-xs">
              @if (c.lastOkAt; as ok) {
                {{ t('lastOk', { when: ok | relativeTime: lang() }) }}
              } @else {
                {{ t('never') }}
              }
            </span>
            <span class="chip" [class.text-good]="c.healthy" [class.text-bad]="!c.healthy">
              {{ c.healthy ? '✓ ' + t('healthy') : '✕ ' + t('unhealthy') }}
            </span>
          </div>
        } @empty {
          @if (!pending()) {
            <p class="text-muted-foreground text-sm">{{ t('none') }}</p>
          }
        }
      </div>
    </section>
  `,
})
export class ConnectionsSection {
  private readonly preload = inject(Preload);
  protected readonly lang = inject(Language).current;
  protected readonly data = resource({ loader: () => this.preload.take(adminConnections, {}) });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [adminConnections, {}] as const);
  private readonly shown = computed(() => valueOr(this.data, null) ?? this.first() ?? null);
  protected readonly pending = computed(() => this.data.isLoading() && !this.first());
  protected readonly list = computed(() => this.shown()?.connections ?? []);
  protected readonly users = computed(() => this.shown()?.users ?? {});
}

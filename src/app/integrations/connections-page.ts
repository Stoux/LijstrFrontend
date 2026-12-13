import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideDownload, lucidePlus, lucideServer } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { listConnections } from '../core/api/fn/integrations/list-connections';
import type { ConnectionView } from '../core/api/models';
import { Language } from '../core/i18n/i18n';
import { RelativeTimePipe } from '../shared/ui/relative-time.pipe';

/** Your connections: type, status line (last sync / event / test), Bewerken. */
@Component({
  selector: 'app-connections-page',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports, RelativeTimePipe],
  providers: [provideIcons({ lucideDownload, lucidePlus, lucideServer })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'integrations'" class="max-w-4xl px-4 py-6 lg:px-8">
      <div class="flex items-end gap-3">
        <!-- min-w-0 + wrap: a wider fallback font (before the display font loads) can't push
             the page wider than the screen -->
        <div class="min-w-0 flex-1">
          <div class="label">{{ t('kicker') }}</div>
          <h1 class="h-display text-4xl break-words lg:text-5xl">{{ t('title') }}</h1>
        </div>
        <a hlmBtn class="shrink-0" routerLink="nieuw" data-testid="new-connection">
          <ng-icon name="lucidePlus" size="14" /> {{ t('add') }}
        </a>
      </div>

      @if (list.isLoading() && !connections().length) {
        <div class="skeleton mt-6 h-24"></div>
      } @else if (!connections().length) {
        <div class="card mt-6 p-6 text-center" data-testid="connections-empty">
          <div class="text-3xl">🖥️</div>
          <div class="mt-1 font-semibold">{{ t('empty.title') }}</div>
          <p class="text-muted-foreground mx-auto mt-1 max-w-md text-sm">{{ t('empty.text') }}</p>
          <a hlmBtn routerLink="nieuw" class="mt-3">{{ t('empty.first') }}</a>
        </div>
      } @else {
        <div class="mt-6 space-y-3">
          @for (c of connections(); track c.id) {
            <div class="card flex items-center gap-4 p-4" data-testid="connection">
              <span class="bg-secondary grid size-11 shrink-0 place-items-center rounded-ui">
                <ng-icon
                  [name]="c.kind === 'seerr' ? 'lucideDownload' : 'lucideServer'"
                  size="20"
                />
              </span>
              <div class="min-w-0 flex-1">
                <div class="truncate font-semibold">{{ c.name }}</div>
                <div class="text-muted-foreground truncate text-xs">
                  {{ t('kind.' + c.kind) }} · {{ c.baseUrl }}
                </div>
                <div class="mt-1 flex items-center gap-1 text-xs" [class.text-good]="ok(c)">
                  <span
                    class="size-2 rounded-full"
                    [class.bg-good]="ok(c)"
                    [class.bg-muted-foreground]="!ok(c)"
                  ></span>
                  @if (c.kind === 'seerr') {
                    {{ t('status.seerr') }}
                  } @else if (c.lastSyncAt) {
                    {{
                      t('status.synced', {
                        items: c.libraryItems.toLocaleString(language.current()),
                      })
                    }}
                    · {{ c.lastSyncAt | relativeTime: language.current() }}
                  } @else if (c.lastEventAt) {
                    {{ t('status.event') }} · {{ c.lastEventAt | relativeTime: language.current() }}
                  } @else {
                    {{ t('status.waiting') }}
                  }
                </div>
              </div>
              <a hlmBtn variant="secondary" size="sm" [routerLink]="[c.id]">{{ t('editLabel') }}</a>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class ConnectionsPage {
  private readonly api = inject(Api);
  protected readonly language = inject(Language);
  protected readonly list = resource({ loader: () => this.api.invoke(listConnections, {}) });
  protected readonly connections = computed<ConnectionView[]>(() =>
    this.list.hasValue() ? (this.list.value() ?? []) : [],
  );

  protected ok(c: ConnectionView): boolean {
    return c.kind === 'seerr' || !!c.lastEventAt || !!c.lastSyncAt;
  }
}

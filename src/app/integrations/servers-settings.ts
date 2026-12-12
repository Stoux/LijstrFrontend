import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight, lucideServer } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { Auth } from '../core/auth/auth';
import { RequestTargets } from '../shared/server/request-targets';
import { integrationsScope } from './integrations-scope';

/**
 * Instellingen › Servers: the servers someone gave you access to (requests, "op server"), and
 * for owners the way to their own connections.
 */
@Component({
  selector: 'app-servers-settings',
  imports: [RouterLink, NgIcon, TranslocoDirective],
  providers: [integrationsScope, provideIcons({ lucideChevronRight, lucideServer })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block max-w-xl space-y-4' },
  template: `
    <ng-container *transloco="let t; prefix: 'integrations.servers'">
      @if (auth.can('integrations')) {
        <a
          routerLink="/instellingen/integraties"
          class="card flex items-center gap-3 p-4"
          data-testid="own-connections"
        >
          <ng-icon name="lucideServer" size="18" class="text-muted-foreground" />
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-semibold">{{ t('own') }}</span>
            <span class="text-muted-foreground block text-xs">{{ t('ownText') }}</span>
          </span>
          <ng-icon name="lucideChevronRight" size="14" class="text-muted-foreground" />
        </a>
      }
      <section class="card p-4" data-testid="server-access">
        <div class="label mb-2">{{ t('access') }}</div>
        @for (s of targets(); track s.connectionId) {
          <div class="flex items-center gap-3 py-1.5 text-sm">
            <span class="min-w-0 flex-1 truncate">{{ s.name }}</span>
            <span
              class="text-xs"
              [class.text-good]="s.linked"
              [class.text-muted-foreground]="!s.linked"
            >
              {{ s.linked ? t('linked') : t('notLinked') }}
            </span>
          </div>
        } @empty {
          <p class="text-muted-foreground text-sm">{{ t('none') }}</p>
        }
      </section>
    </ng-container>
  `,
})
export class ServersSettings {
  protected readonly auth = inject(Auth);
  protected readonly targets = inject(RequestTargets).list;
}

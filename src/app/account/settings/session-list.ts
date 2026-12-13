import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { endSession } from '../../core/api/fn/me/end-session';
import { mySessions } from '../../core/api/fn/me/my-sessions';
import type { SessionInfo } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { apiContext } from '../../core/http/api-context';
import { Language } from '../../core/i18n/i18n';
import { Notifier } from '../../core/notify/notifier';
import { Preload, preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { ConfirmButton } from '../../shared/ui/confirm-button';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';

/** "Firefox · Mac" from a user agent; null when it says nothing we know. */
export function deviceLabel(agent: string | null | undefined): string | null {
  if (!agent) return null;
  const browser = /Edg\//.test(agent)
    ? 'Edge'
    : /Firefox\//.test(agent)
      ? 'Firefox'
      : /Chrome\//.test(agent)
        ? 'Chrome'
        : /Safari\//.test(agent)
          ? 'Safari'
          : null;
  const os = /iPhone|iPad/.test(agent)
    ? 'iOS'
    : /Android/.test(agent)
      ? 'Android'
      : /Mac OS X|Macintosh/.test(agent)
        ? 'Mac'
        : /Windows/.test(agent)
          ? 'Windows'
          : /Linux/.test(agent)
            ? 'Linux'
            : null;
  const parts = [browser, os].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/**
 * Settings › Account › Sessies: where you're logged in (this browser first), each one can be
 * logged out. Logging out this one is logging out.
 */
@Component({
  selector: 'app-session-list',
  imports: [TranslocoDirective, ShortDatePipe, ConfirmButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      *transloco="let t; prefix: 'account.settings.sessions'"
      class="text-sm"
      data-testid="sessions"
    >
      <div class="label mb-2">{{ t('title') }}</div>
      @for (s of items(); track s.id) {
        <div class="flex items-center justify-between gap-3 py-1" data-testid="session">
          <span class="min-w-0">
            <span class="font-medium">{{ label(s) ?? t('unknown') }}</span>
            @if (s.current) {
              <span class="text-muted-foreground"> · {{ t('this') }}</span>
            }
            <span class="text-muted-foreground block text-xs">
              {{ t('since', { date: s.createdAt | shortDate: language.current() }) }}
              ·
              {{ t('lastSeen', { date: s.lastSeenAt | shortDate: language.current() }) }}
              @if (s.rememberMe) {
                · {{ t('remembered') }}
              }
            </span>
          </span>
          <app-confirm-button
            class="shrink-0"
            [question]="s.current ? t('endThisConfirm') : t('endConfirm')"
            [action]="t('endYes')"
            (confirmed)="end(s)"
          >
            {{ t('end') }}
          </app-confirm-button>
        </div>
      } @empty {
        @if (!pending()) {
          <p class="text-muted-foreground">{{ t('none') }}</p>
        }
      }
    </div>
  `,
})
export class SessionList {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly language = inject(Language);

  private readonly preload = inject(Preload);
  protected readonly sessions = resource({ loader: () => this.preload.take(mySessions, {}) });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [mySessions, {}] as const);
  protected readonly items = computed(
    () => valueOr(this.sessions, null as SessionInfo[] | null) ?? this.first() ?? [],
  );
  protected readonly pending = computed(() => this.sessions.isLoading() && !this.first());

  protected label(s: SessionInfo): string | null {
    return deviceLabel(s.device);
  }

  protected async end(s: SessionInfo): Promise<void> {
    try {
      await this.api.invoke(endSession, { id: s.id }, apiContext({ inline: ['not_found'] }));
    } catch {
      // gone already (expired, or ended elsewhere): the list below says how it is now
    }
    if (s.current) {
      this.auth.set(null);
      await this.router.navigate(['/login']);
      return;
    }
    this.notifier.success(this.transloco.translate('account.settings.sessions.ended'));
    this.sessions.reload();
  }
}

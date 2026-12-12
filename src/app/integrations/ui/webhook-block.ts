import { ChangeDetectionStrategy, Component, inject, input, model, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideCopy, lucideRefreshCw } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { regenerateWebhook } from '../../core/api/fn/integrations/regenerate-webhook';
import type { ConnectionKind } from '../../core/api/models';

/**
 * The webhook URL to paste into Jellyfin's webhook plugin or Plex: the token in it is the secret,
 * so it's masked until you copy it. A new link kills the old one.
 */
@Component({
  selector: 'app-webhook-block',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports],
  providers: [provideIcons({ lucideCheck, lucideCopy, lucideRefreshCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block space-y-3' },
  template: `
    <ng-container *transloco="let t; prefix: 'integrations.webhook'">
      <p class="text-muted-foreground text-sm">{{ t('where.' + kind()) }}</p>
      @if (url(); as u) {
        <div class="flex gap-2">
          <input
            class="input font-mono text-xs!"
            readonly
            [value]="masked(u)"
            [attr.aria-label]="t('url')"
            data-testid="webhook-url"
          />
          <button
            hlmBtn
            variant="secondary"
            size="sm"
            type="button"
            [attr.aria-label]="t('copy')"
            (click)="copy(u)"
          >
            <ng-icon [name]="copied() ? 'lucideCheck' : 'lucideCopy'" size="12" />
          </button>
          @if (connectionId(); as id) {
            <button
              hlmBtn
              variant="secondary"
              size="sm"
              type="button"
              [attr.aria-label]="t('regenerate')"
              [attr.title]="t('regenerate')"
              (click)="regenerate(id)"
            >
              <ng-icon name="lucideRefreshCw" size="12" />
            </button>
          }
        </div>
      } @else if (connectionId(); as id) {
        <button hlmBtn variant="secondary" size="sm" type="button" (click)="regenerate(id)">
          <ng-icon name="lucideRefreshCw" size="12" /> {{ t('make') }}
        </button>
      }
    </ng-container>
  `,
})
export class WebhookBlock {
  readonly kind = input.required<ConnectionKind>();
  readonly connectionId = input<number | null>(null);
  /** Only known right after creating or regenerating; the server never shows it again. */
  readonly url = model<string | null>(null);

  private readonly api = inject(Api);
  protected readonly copied = signal(false);

  protected masked(url: string): string {
    const cut = url.lastIndexOf('/') + 1;
    const token = url.slice(cut);
    return token.length > 6 ? `${url.slice(0, cut)}${token.slice(0, 4)}••••••` : url;
  }

  protected async copy(url: string): Promise<void> {
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1500);
  }

  protected async regenerate(id: number): Promise<void> {
    this.url.set((await this.api.invoke(regenerateWebhook, { id })).url);
  }
}

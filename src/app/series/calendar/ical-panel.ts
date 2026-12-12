import {
  ChangeDetectionStrategy,
  Component,
  inject,
  linkedSignal,
  output,
  resource,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideCopy, lucideRefreshCw } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { SeriesApi } from '../data/series-api';

/**
 * Your personal iCal feed: a secret URL with the upcoming episodes of shows you watch. A new
 * link kills the old one; "Uitzetten" removes it.
 */
@Component({
  selector: 'app-ical-panel',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports],
  providers: [provideIcons({ lucideCheck, lucideCopy, lucideRefreshCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'series.ical'"
      class="card max-w-2xl space-y-4 p-5"
      data-testid="ical-panel"
    >
      <h2 class="h-display text-2xl">{{ t('title') }}</h2>
      <p class="text-muted-foreground text-sm">{{ t('text') }}</p>
      @if (url(); as u) {
        <div class="flex gap-2">
          <input
            class="input font-mono text-xs!"
            readonly
            [value]="u"
            [attr.aria-label]="t('url')"
          />
          <button hlmBtn variant="secondary" type="button" (click)="copy(u)">
            <ng-icon [name]="copied() ? 'lucideCheck' : 'lucideCopy'" size="14" />
            {{ copied() ? t('copied') : t('copy') }}
          </button>
        </div>
        <div class="flex flex-wrap items-center gap-3 border-t pt-3">
          <button hlmBtn variant="secondary" type="button" class="text-bad" (click)="renew()">
            <ng-icon name="lucideRefreshCw" size="14" /> {{ t('renew') }}
          </button>
          <span class="text-muted-foreground text-xs">{{ t('renewText') }}</span>
          <button type="button" class="link ml-auto text-sm" (click)="stop()">
            {{ t('stop') }}
          </button>
        </div>
      } @else if (!current.isLoading()) {
        <button hlmBtn type="button" (click)="renew()">{{ t('start') }}</button>
      }
      <button type="button" class="link text-sm" (click)="closed.emit()">← {{ t('back') }}</button>
    </section>
  `,
})
export class IcalPanel {
  readonly closed = output<void>();

  private readonly api = inject(SeriesApi);
  protected readonly current = resource({ loader: () => this.api.ical() });
  protected readonly url = linkedSignal<string | null>(() =>
    this.current.hasValue() ? (this.current.value()?.url ?? null) : null,
  );
  protected readonly copied = signal(false);

  protected async copy(url: string): Promise<void> {
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1500);
  }

  protected async renew(): Promise<void> {
    this.url.set((await this.api.newIcal()).url ?? null);
  }

  protected async stop(): Promise<void> {
    await this.api.stopIcal();
    this.url.set(null);
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { placeRequest } from '../../core/api/fn/integrations/place-request';
import { Notifier } from '../../core/notify/notifier';
import { TMDB } from '../ui/tmdb';
import { RequestTargets } from './request-targets';

export interface RequestSeason {
  n: number;
  /** Already on the server. */
  present: boolean;
}

/**
 * Request a title through Seerr (prototype integrations.html, request dialog): for series the
 * missing seasons ticked, the Seerr connection when you can use more than one. Quality and
 * target server are the connection's defaults; quotas and approval stay in Seerr.
 */
@Component({
  selector: 'app-request-dialog',
  imports: [TranslocoDirective, HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <ng-container *transloco="let t; prefix: 'server.request'">
      <button
        type="button"
        tabindex="-1"
        class="fixed inset-0 z-[60] cursor-default bg-black/60"
        [attr.aria-label]="t('cancel')"
        (click)="closed.emit()"
      ></button>
      <div
        class="bg-surface fixed inset-x-0 bottom-0 z-[61] max-h-[90dvh] overflow-auto rounded-t-card border p-5 pb-8 sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[440px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-card"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="t('title', { title: title() })"
        data-testid="request-dialog"
      >
        <div class="flex gap-3">
          @if (poster(); as p) {
            <img class="w-16 rounded-ui" [src]="tmdb + 'w154' + p" alt="" />
          }
          <div class="min-w-0">
            <div class="label">{{ t('via', { name: target()?.name ?? 'Seerr' }) }}</div>
            <div class="h-display truncate text-2xl">{{ title() }}</div>
          </div>
        </div>

        @if (seasons().length) {
          <div class="label mt-4">{{ t('seasons') }}</div>
          <div class="mt-2 grid grid-cols-4 gap-2">
            @for (s of seasons(); track s.n) {
              <label class="chip justify-center py-1.5!" [class.chip-on]="picked().has(s.n)">
                <input
                  type="checkbox"
                  class="size-3.5"
                  [checked]="picked().has(s.n) || s.present"
                  [disabled]="s.present"
                  (change)="toggle(s.n)"
                />
                S{{ s.n }}{{ s.present ? ' ✓' : '' }}
              </label>
            }
          </div>
          @if (presentText(); as p) {
            <p class="text-muted-foreground mt-1 text-xs">{{ t('present', { seasons: p }) }}</p>
          }
        }

        @if (targets().length > 1) {
          <label class="mt-4 block">
            <span class="label">{{ t('target') }}</span>
            <select #pick class="input mt-1" (change)="connectionId.set(+pick.value)">
              @for (c of targets(); track c.connectionId) {
                <option [value]="c.connectionId" [selected]="c.connectionId === connectionId()">
                  {{ c.name }}
                </option>
              }
            </select>
          </label>
        }
        @if (target() && !target()?.linked) {
          <p class="text-bad mt-3 text-xs" role="alert">{{ t('notLinked') }}</p>
        }

        <button
          hlmBtn
          type="button"
          class="mt-4 w-full"
          [disabled]="busy() || (seasons().length > 0 && !picked().size) || !target()?.linked"
          (click)="send()"
          data-testid="request-send"
        >
          {{ seasons().length ? t('sendSeasons', { n: picked().size }) : t('send') }}
        </button>
        <button
          type="button"
          class="text-muted-foreground mt-3 w-full text-sm"
          (click)="closed.emit()"
        >
          {{ t('cancel') }}
        </button>
      </div>
    </ng-container>
  `,
})
export class RequestDialog {
  readonly titleId = input.required<number>();
  readonly title = input.required<string>();
  readonly poster = input<string | null>(null);
  /** Series: every main season and whether it's on the server already. Empty for films. */
  readonly seasons = input<readonly RequestSeason[]>([]);
  readonly closed = output<void>();
  readonly requested = output<string>();

  private readonly api = inject(Api);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly tmdb = TMDB;
  protected readonly targets = inject(RequestTargets).list;

  protected readonly connectionId = linkedSignal(() => this.targets()[0]?.connectionId ?? null);
  protected readonly target = computed(() =>
    this.targets().find((c) => c.connectionId === this.connectionId()),
  );
  protected readonly picked = linkedSignal<ReadonlySet<number>>(
    () =>
      new Set(
        this.seasons()
          .filter((s) => !s.present)
          .map((s) => s.n),
      ),
  );
  protected readonly presentText = computed(() =>
    this.seasons()
      .filter((s) => s.present)
      .map((s) => `S${s.n}`)
      .join(', '),
  );
  protected readonly busy = signal(false);

  protected toggle(n: number): void {
    this.picked.update((set) => {
      const next = new Set(set);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });
  }

  protected async send(): Promise<void> {
    const target = this.target();
    if (!target) return;
    this.busy.set(true);
    try {
      await this.api.invoke(placeRequest, {
        body: {
          titleId: this.titleId(),
          connectionId: target.connectionId,
          seasons: [...this.picked()].sort((a, b) => a - b),
        },
      });
      this.notifier.success(this.transloco.translate('server.request.sent', { name: target.name }));
      this.requested.emit(target.name);
      this.closed.emit();
    } finally {
      this.busy.set(false);
    }
  }
}

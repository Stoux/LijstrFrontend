import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  resource,
  signal,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Notifier } from '../../core/notify/notifier';
import { valueOr } from '../../core/resource';
import { SeriesApi } from '../data/series-api';
import type { EpisodeGroup } from '../data/series-models';

/**
 * "Afleveringsvolgorde voorstellen": pick one of TMDB's episode groups (with its season and
 * episode counts as a preview), add a note; it lands in the admin queue.
 */
@Component({
  selector: 'app-order-dialog',
  imports: [TranslocoDirective, HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div
      *transloco="let t; prefix: 'series.show.order'"
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center"
    >
      <form
        class="bg-surface max-h-[85dvh] w-full space-y-3 overflow-y-auto rounded-t-card border p-5 sm:max-w-md sm:rounded-card"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="t('title')"
        data-testid="order-dialog"
        (submit)="$event.preventDefault(); send(note.value)"
      >
        <h2 class="h-display text-2xl">{{ t('title') }}</h2>
        <p class="text-muted-foreground text-sm">{{ t('text', { current: current() }) }}</p>
        @if (groups.isLoading()) {
          <div class="skeleton h-24"></div>
        } @else if (!options().length) {
          <p class="text-sm">{{ t('none') }}</p>
        } @else {
          <ul class="divide-y rounded-ui border">
            @for (g of options(); track g.id) {
              <li>
                <label class="flex items-center gap-3 px-3 py-2 text-sm">
                  <input
                    type="radio"
                    name="group"
                    [checked]="picked() === g.id"
                    (change)="picked.set(g.id)"
                  />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate">{{ g.name }}</span>
                    <span class="text-muted-foreground text-xs">{{
                      t('counts', { s: g.seasons, e: g.episodes })
                    }}</span>
                  </span>
                </label>
              </li>
            }
          </ul>
        }
        <label class="block">
          <span class="label">{{ t('note') }}</span>
          <textarea
            #note
            rows="2"
            class="input mt-1 resize-none"
            [placeholder]="t('notePlaceholder')"
          ></textarea>
        </label>
        <div class="flex gap-2">
          <button hlmBtn variant="ghost" type="button" class="flex-1" (click)="closed.emit()">
            {{ t('cancel') }}
          </button>
          <button hlmBtn type="submit" class="flex-1" [disabled]="!picked() || sending()">
            {{ t('send') }}
          </button>
        </div>
      </form>
    </div>
  `,
})
export class OrderDialog {
  readonly showId = input.required<number>();
  readonly current = input.required<string>();
  readonly closed = output<void>();

  private readonly api = inject(SeriesApi);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly picked = signal<string | null>(null);
  protected readonly sending = signal(false);

  protected readonly groups = resource({
    params: () => this.showId(),
    loader: ({ params }) => this.api.episodeGroups(params),
  });
  protected readonly options = () => valueOr(this.groups, [] as EpisodeGroup[]);

  protected async send(note: string): Promise<void> {
    const groupId = this.picked();
    if (!groupId) {
      return;
    }
    this.sending.set(true);
    try {
      await this.api.suggestOrder(this.showId(), {
        groupId,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      this.notifier.success(this.transloco.translate('series.show.order.sent'));
      this.closed.emit();
    } finally {
      this.sending.set(false);
    }
  }
}

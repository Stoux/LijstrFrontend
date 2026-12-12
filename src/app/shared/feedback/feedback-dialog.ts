import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Notifier } from '../../core/notify/notifier';
import { Feedback } from './feedback';

const MAX = 4000;

/** Rendered by the shell while `Feedback.openFor` is set. */
@Component({
  selector: 'app-feedback-dialog',
  imports: [TranslocoDirective, HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'feedback.close()' },
  template: `
    <ng-container *transloco="let t; prefix: 'feedback'">
      <button
        type="button"
        tabindex="-1"
        class="fixed inset-0 z-[60] cursor-default bg-black/60"
        [attr.aria-label]="t('cancel')"
        (click)="feedback.close()"
      ></button>
      <form
        class="bg-surface fixed inset-x-0 bottom-0 z-[61] max-h-[90dvh] overflow-auto rounded-t-card border p-5 pb-8 sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[460px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-title"
        data-testid="feedback-dialog"
        (submit)="$event.preventDefault(); send()"
      >
        <h2 id="feedback-title" class="h-display text-2xl">{{ t('title') }}</h2>
        <p class="text-muted-foreground mt-1 text-sm">{{ t('text') }}</p>
        <label class="label mt-4 block" for="feedback-text">{{ t('label') }}</label>
        <textarea
          #box
          id="feedback-text"
          class="input mt-1 min-h-32"
          [placeholder]="t('placeholder')"
          [value]="text()"
          (input)="text.set($any($event.target).value)"
        ></textarea>
        @if (tooLong()) {
          <p class="text-bad mt-1 text-xs">{{ t('tooLong') }}</p>
        }
        <label class="mt-3 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            class="size-4"
            [checked]="withShot()"
            (change)="withShot.set($any($event.target).checked)"
          />
          {{ t('screenshot') }}
        </label>
        <p class="text-faint mt-2 truncate text-xs">{{ t('page', { url: page() }) }}</p>
        <div class="mt-5 grid grid-cols-2 gap-2">
          <button hlmBtn variant="secondary" type="button" (click)="feedback.close()">
            {{ t('cancel') }}
          </button>
          <button hlmBtn type="submit" [disabled]="busy() || !text().trim() || tooLong()">
            {{ t('send') }}
          </button>
        </div>
      </form>
    </ng-container>
  `,
})
export class FeedbackDialog {
  protected readonly feedback = inject(Feedback);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  private readonly box = viewChild.required<ElementRef<HTMLTextAreaElement>>('box');

  protected readonly text = signal('');
  protected readonly withShot = signal(false);
  protected readonly busy = signal(false);
  protected readonly page = computed(() => this.feedback.openFor() ?? '');
  protected readonly tooLong = computed(() => this.text().length > MAX);

  constructor() {
    afterNextRender(() => this.box().nativeElement.focus());
  }

  protected async send(): Promise<void> {
    this.busy.set(true);
    try {
      // a failed screenshot shouldn't cost the message
      const shot = this.withShot() ? await this.feedback.screenshot().catch(() => null) : null;
      await this.feedback.send(this.text().trim(), this.page(), shot);
      this.notifier.success(this.transloco.translate('feedback.sent'));
      this.feedback.close();
    } finally {
      this.busy.set(false);
    }
  }
}

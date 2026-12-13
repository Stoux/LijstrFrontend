import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Thread } from '../../shared/thread/thread';

/** Discussie: talk about the show itself (replies to someone's score live on Meningen). */
@Component({
  selector: 'app-show-discussion',
  imports: [TranslocoDirective, Thread],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t; prefix: 'series.show.discussion'" data-testid="discussion">
      <h2 class="h-display mb-3 text-2xl">
        {{ t('title') }}
        @if (count() !== null) {
          <span class="text-muted-foreground num text-base">{{ count() }}</span>
        }
      </h2>
      <app-thread
        [titleId]="showId()"
        [group]="group()"
        [canWrite]="!readOnly()"
        (countChange)="count.set($event)"
      />
    </section>
  `,
})
export class ShowDiscussion {
  readonly showId = input.required<number>();
  readonly group = input.required<string>();
  readonly readOnly = input(false);
  protected readonly count = signal<number | null>(null);
}

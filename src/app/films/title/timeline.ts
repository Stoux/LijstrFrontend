import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { getTitleTimeline } from '../../core/api/fn/titles/get-title-timeline';
import type { TimelineEvent, UserRef } from '../../core/api/models';
import { Language } from '../../core/i18n/i18n';
import { valueOr } from '../../core/resource';
import { formatScore } from '../../shared/calc/scores';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';

/** Everything that happened to a title in the group, newest first. */
@Component({
  selector: 'app-title-timeline',
  imports: [TranslocoDirective, ShortDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ol *transloco="let t; prefix: 'films.timeline'" class="space-y-0" data-testid="timeline">
      @if (events.isLoading()) {
        <li class="skeleton h-10"></li>
      }
      @for (e of list(); track $index) {
        <li class="flex gap-3 border-b py-2 text-sm last:border-0">
          <span class="text-muted-foreground w-20 shrink-0 text-xs leading-5">{{
            e.at | shortDate: lang()
          }}</span>
          <span>{{ t(e.kind + (e.partial ? 'Partial' : ''), params(e)) }}</span>
        </li>
      } @empty {
        @if (!events.isLoading()) {
          <li class="text-muted-foreground text-sm">{{ t('empty') }}</li>
        }
      }
    </ol>
  `,
})
export class TitleTimeline {
  readonly titleId = input.required<number>();
  readonly group = input.required<string>();
  readonly users = input.required<ReadonlyMap<number, UserRef>>();
  /** Name for the viewer's own events. */
  readonly you = input('');
  readonly meId = input<number | null>(null);

  private readonly api = inject(Api);
  protected readonly lang = inject(Language).current;

  protected readonly events = resource({
    params: () => ({ id: this.titleId(), group: this.group() }),
    loader: ({ params }) => this.api.invoke(getTitleTimeline, params),
  });
  protected readonly list = computed(() => valueOr(this.events, [] as TimelineEvent[]));

  protected params(e: TimelineEvent): Record<string, string> {
    const user = e.user == null ? null : this.users().get(e.user);
    return {
      name: e.user === this.meId() ? this.you() : (user?.displayName ?? '?'),
      s: formatScore(e.s),
      previous: formatScore(e.previous),
      field: e.field ?? '',
      from: e.from ?? '–',
      to: e.to ?? '–',
      source: e.source ?? '',
    };
  }
}

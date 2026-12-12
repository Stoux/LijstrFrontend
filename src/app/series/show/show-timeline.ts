import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { memberColor } from '../../films/list/cells';
import { Language } from '../../core/i18n/i18n';
import { valueOr } from '../../core/resource';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { SeriesApi } from '../data/series-api';
import type { TimelineEvent, TimelineKind, UserRef } from '../data/series-models';

type Filter = 'all' | 'rating' | 'watch' | 'talk' | 'data';
const FILTERS: Filter[] = ['all', 'rating', 'watch', 'talk', 'data'];
const FILTER_OF: Record<TimelineKind, Filter> = {
  rating: 'rating',
  rerating: 'rating',
  watch: 'watch',
  comment: 'talk',
  added: 'data',
  field: 'data',
  score: 'data',
};
const DAY = 86_400_000;

/** Tijdlijn: a literal change log of the show, newest first, in buckets (Vandaag, Deze week…). */
@Component({
  selector: 'app-show-timeline',
  imports: [TranslocoDirective, ShortDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t; prefix: 'series.show.timeline'" data-testid="timeline">
      <div class="mb-4 flex flex-wrap gap-1.5">
        @for (f of filters; track f) {
          <button
            type="button"
            class="chip"
            [class.chip-on]="filter() === f"
            [attr.aria-pressed]="filter() === f"
            (click)="filter.set(f)"
          >
            {{ t('filter.' + f) }}
          </button>
        }
      </div>
      @if (!groups().length) {
        <p class="text-muted-foreground text-sm">{{ t('empty') }}</p>
      }
      @for (g of groups(); track g.bucket) {
        <div class="mb-5">
          <div class="label mb-2">
            {{ g.bucket.startsWith('y') ? g.bucket.slice(1) : t('bucket.' + g.bucket) }}
          </div>
          <ol class="ml-3 border-l">
            @for (e of g.items; track $index) {
              <li class="relative pb-3 pl-5">
                <span
                  class="absolute top-1.5 -left-[5px] size-2.5 rounded-full"
                  [style.background]="dot(e)"
                ></span>
                <div class="flex items-start gap-2 text-sm">
                  <span class="min-w-0 flex-1">
                    @if (e.user; as user) {
                      <b>{{ user === meId() ? t('you') : nameOf(user) }}</b>
                    }
                    {{ t('kind.' + kindKey(e), params(e)) }}
                    @if (e.s; as s) {
                      <b class="num" [style.color]="color(s)">{{ score(s) }}</b>
                    }
                    @if (e.previous; as previous) {
                      <span class="text-muted-foreground"
                        >({{ t('was', { s: score(previous) }) }})</span
                      >
                    }
                  </span>
                  <span class="text-muted-foreground num shrink-0 text-[11px]">{{
                    e.at | shortDate: language.current()
                  }}</span>
                </div>
              </li>
            }
          </ol>
        </div>
      }
    </section>
  `,
})
export class ShowTimeline {
  readonly showId = input.required<number>();
  readonly group = input.required<string>();
  readonly people = input.required<readonly UserRef[]>();
  readonly meId = input<number | null>(null);

  private readonly api = inject(SeriesApi);
  protected readonly language = inject(Language);
  protected readonly filters = FILTERS;
  protected readonly filter = signal<Filter>('all');

  private readonly events = resource({
    params: () => ({ id: this.showId(), group: this.group() }),
    loader: ({ params }) => this.api.timeline(params.id, params.group),
  });

  protected readonly groups = computed(() => {
    const f = this.filter();
    const list = valueOr(this.events, [] as TimelineEvent[])
      .filter((e) => f === 'all' || FILTER_OF[e.kind] === f)
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const out: { bucket: string; items: TimelineEvent[] }[] = [];
    for (const e of list) {
      const bucket = this.bucketOf(e.at);
      if (out.at(-1)?.bucket !== bucket) {
        out.push({ bucket, items: [] });
      }
      out.at(-1)?.items.push(e);
    }
    return out;
  });

  protected kindKey(e: TimelineEvent): string {
    if (e.kind === 'comment') {
      return e.onUser == null ? 'discussion' : e.onUser === this.meId() ? 'replyYou' : 'reply';
    }
    return e.kind;
  }

  protected params(e: TimelineEvent): Record<string, string> {
    return {
      name: e.onUser != null ? this.nameOf(e.onUser) : '',
      field: e.field ?? '',
      source: e.source ?? '',
      from: e.from ?? '',
      to: e.to ?? '',
    };
  }

  protected nameOf(id: number): string {
    return (
      this.people()
        .find((p) => p.id === id)
        ?.displayName.split(' ')[0] ?? '?'
    );
  }

  protected dot(e: TimelineEvent): string {
    if (e.s != null) return scoreColor(e.s) ?? 'var(--primary)';
    if (e.kind === 'comment') return 'var(--primary)';
    if (e.kind === 'watch') return e.user != null ? memberColor(e.user) : 'var(--foreground)';
    return 'var(--muted-foreground)';
  }

  protected score(s: number): string {
    return formatScore(s);
  }

  protected color(s: number): string | null {
    return scoreColor(s);
  }

  private bucketOf(at: string): string {
    const days = (Date.now() - Date.parse(at)) / DAY;
    if (days < 1) return 'today';
    if (days < 7) return 'week';
    if (days < 31) return 'month';
    if (days < 365) return 'year';
    return `y${new Date(at).getFullYear()}`;
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Language } from '../../core/i18n/i18n';
import { preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { TMDB } from '../../shared/ui/tmdb';
import { epCode } from '../calc/series-display';
import { SeriesApi } from '../data/series-api';
import type { CalendarItem, CalendarLayer, CalendarView } from '../data/series-models';
import { seriesScope } from '../series-scope';
import { addDays, dayKey, groupByDay } from './calendar-days';

const DAYS = 14;
const ROWS = 7;
const LAYERS: CalendarLayer[] = ['watching', 'wish', 'returning', 'reviewers'];

/** The agenda's call; the home route starts it too (core/preload.ts). */
export function homeAgendaQuery() {
  const today = dayKey(new Date());
  return { from: today, to: addDays(today, DAYS - 1), layers: LAYERS, specials: false };
}

/** One line: a show's episodes of one day (a double drop is one row) or a film. */
interface AgendaRow {
  item: CalendarItem;
  /** That day's episodes of the show, in order. */
  eps: CalendarItem[];
}

/**
 * Home's "Binnenkort" (prototype dashboard): the next two weeks of the calendar, per day, empty
 * days skipped, at most seven rows. Everything else lives on Kalender.
 */
@Component({
  selector: 'app-home-agenda',
  imports: [RouterLink, TranslocoDirective],
  providers: [seriesScope],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section *transloco="let t; prefix: 'series.calendar'" data-testid="home-agenda">
      <div class="mb-2 flex items-end justify-between">
        <h2 class="h-display text-2xl">{{ t('soon') }}</h2>
        <a routerLink="/kalender" class="label hover:text-foreground">{{ t('title') }}</a>
      </div>
      @if (waiting() && !days().length) {
        <div class="skeleton h-32" aria-busy="true"></div>
      }
      @for (g of days(); track g.key) {
        <div class="mt-2">
          <div class="label" [class.text-primary!]="g.today">
            @if (g.today) {
              {{ t('today') }}
            } @else if (g.key === tomorrow) {
              {{ t('tomorrow') }}
            } @else {
              {{ dayLabel(g.key) }}
            }
          </div>
          @for (
            r of g.rows;
            track r.item.show.id + '-' + r.item.kind + '-' + (r.item.ep?.id ?? 0)
          ) {
            <a
              class="hover:bg-secondary -mx-1 flex items-center gap-3 rounded-ui px-1 py-1.5"
              [routerLink]="link(r.item)"
              data-testid="agenda-row"
            >
              @if (r.item.show.poster; as p) {
                <img
                  class="h-12 w-8 shrink-0 rounded object-cover"
                  [src]="tmdb + 'w92' + p"
                  alt=""
                />
              } @else {
                <span class="bg-secondary block h-12 w-8 shrink-0 rounded"></span>
              }
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-semibold">{{ r.item.show.title }}</span>
                <span class="text-muted-foreground block truncate text-xs tabular-nums">
                  @if (!r.item.ep) {
                    {{ t('cinema') }}
                  } @else if (r.item.kind === 'premiere') {
                    {{ t('seasonStarts', { n: r.item.ep.s }) }}
                  } @else if (r.eps.length > 1) {
                    {{ t('epsRange', { code: code(r), e: lastE(r), n: r.eps.length }) }}
                  } @else {
                    {{ code(r) }}
                  }
                </span>
              </span>
              <span
                class="chip shrink-0 py-0.5! text-[10px]!"
                [class.chip-on]="r.item.layer === 'watching'"
                >{{ t('layerShort.' + r.item.layer) }}</span
              >
            </a>
          }
        </div>
      } @empty {
        @if (!waiting()) {
          <p class="text-muted-foreground text-sm">{{ t('soonEmpty') }}</p>
        }
      }
    </section>
  `,
})
export class HomeAgenda {
  private readonly api = inject(SeriesApi);
  private readonly language = inject(Language);
  protected readonly tmdb = TMDB;
  private readonly today = dayKey(new Date());
  protected readonly tomorrow = addDays(this.today, 1);

  protected readonly data = resource({ loader: () => this.api.calendar(homeAgendaQuery()) });
  /** What the home route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => this.api.calendarCall(homeAgendaQuery()));
  /** No answer yet, not even the preloaded one. */
  protected readonly waiting = computed(() => this.data.isLoading() && !this.first());

  protected readonly days = computed(() => {
    const view = valueOr(this.data, null as CalendarView | null) ?? this.first() ?? null;
    // unseen only: what's coming, not what you already logged
    const items = (view?.items ?? []).filter((i) => !i.seen);
    let left = ROWS;
    const out: { key: string; today: boolean; rows: AgendaRow[] }[] = [];
    for (const g of groupByDay(items, this.today)) {
      if (g.past || !g.items.length || left <= 0) continue;
      const rows: AgendaRow[] = [];
      for (const item of g.items) {
        const same =
          item.ep &&
          item.kind !== 'premiere' &&
          rows.find(
            (r) => r.item.ep && r.item.show.id === item.show.id && r.item.kind !== 'premiere',
          );
        if (same) {
          same.eps.push(item);
        } else if (left > 0) {
          rows.push({ item, eps: [item] });
          left--;
        }
      }
      out.push({ key: g.key, today: g.today, rows });
    }
    return out;
  });

  protected code(r: AgendaRow): string {
    return epCode(r.eps[0]?.ep);
  }

  protected lastE(r: AgendaRow): number | string {
    return r.eps.at(-1)?.ep?.e ?? '';
  }

  protected link(item: CalendarItem): unknown[] {
    return item.ep ? ['/series', item.show.id] : ['/film', item.show.id];
  }

  protected dayLabel(key: string): string {
    return new Date(`${key}T12:00:00Z`).toLocaleDateString(this.language.current(), {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  }
}

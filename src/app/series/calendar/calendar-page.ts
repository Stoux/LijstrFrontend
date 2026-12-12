import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideBookmark,
  lucideCalendar,
  lucideCheck,
  lucideChevronLeft,
  lucideChevronRight,
} from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { setTitleState } from '../../core/api/fn/my-titles/set-title-state';
import { Language } from '../../core/i18n/i18n';
import { TMDB } from '../../films/list/cells';
import { Checkin } from '../checkin/checkin';
import { CheckinSheet } from '../checkin/checkin-sheet';
import { epCode } from '../calc/series-display';
import { SeriesApi } from '../data/series-api';
import type { CalendarItem, CalendarLayer, CalendarView } from '../data/series-models';
import { addDays, dayKey, groupByDay, itemDay, monthGrid, shiftMonth } from './calendar-days';
import { IcalPanel } from './ical-panel';

const LAYERS: { key: CalendarLayer; color: string }[] = [
  { key: 'watching', color: 'var(--primary)' },
  { key: 'wish', color: '#3fb68b' },
  { key: 'returning', color: '#f2a93b' },
  { key: 'reviewers', color: '#7c9cff' },
];
const AHEAD = 45;

/**
 * Kalender (OPEN-QUESTIONS §22): Lijst (default, opens on today with the last days above, goes
 * back in time) and Maand (tap a day = that day in the list). Aired episodes of shows you watch
 * get "SxEy gezien", film premières a Wil zien bookmark. Layers as chips / sidebar, iCal feed.
 */
@Component({
  selector: 'app-calendar-page',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports, CheckinSheet, IcalPanel],
  providers: [
    provideIcons({
      lucideBookmark,
      lucideCalendar,
      lucideCheck,
      lucideChevronLeft,
      lucideChevronRight,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './calendar-page.html',
})
export class CalendarPage {
  private readonly api = inject(SeriesApi);
  private readonly titles = inject(Api);
  private readonly checkin = inject(Checkin);
  private readonly injector = inject(Injector);
  protected readonly language = inject(Language);
  protected readonly tmdb = TMDB;
  protected readonly layers = LAYERS;

  protected readonly today = signal(dayKey(new Date()));
  protected readonly view = signal<'list' | 'month'>('list');
  protected readonly back = signal(30);
  protected readonly monthOffset = signal(0);
  protected readonly on = signal<ReadonlySet<CalendarLayer>>(new Set(LAYERS.map((l) => l.key)));
  protected readonly specials = signal(false);
  protected readonly icalOpen = signal(false);
  /** Checked in or bookmarked here, before a reload says so. */
  protected readonly seenHere = signal<ReadonlySet<number>>(new Set());
  protected readonly wished = signal<ReadonlySet<number>>(new Set());

  protected readonly yesterday = computed(() => addDays(this.today(), -1));
  protected readonly tomorrow = computed(() => addDays(this.today(), 1));
  /** Monday first, short names in the current language (5 Jan 2026 is a Monday). */
  protected readonly weekdays = computed(() =>
    Array.from({ length: 7 }, (_, i) =>
      new Date(Date.UTC(2026, 0, 5 + i, 12)).toLocaleDateString(this.language.current(), {
        weekday: 'short',
        timeZone: 'UTC',
      }),
    ),
  );
  protected readonly month = computed(() => shiftMonth(this.today(), this.monthOffset()));
  protected readonly cells = computed(() => monthGrid(this.month().year, this.month().month));

  private readonly range = computed(() => {
    const cells = this.cells();
    const listFrom = addDays(this.today(), -this.back());
    const listTo = addDays(this.today(), AHEAD);
    const first = cells[0].key;
    const last = addDays(cells[cells.length - 1].key, 1);
    return {
      from: this.view() === 'month' && first < listFrom ? first : listFrom,
      to: this.view() === 'month' && last > listTo ? last : listTo,
    };
  });

  protected readonly data = resource({
    params: () => ({ ...this.range(), specials: this.specials() }),
    loader: ({ params }) => this.api.calendar({ ...params, layers: LAYERS.map((l) => l.key) }),
  });
  private readonly view$ = computed<CalendarView | null>(() =>
    this.data.hasValue() ? (this.data.value() ?? null) : null,
  );
  private readonly items = computed(() => this.view$()?.items ?? []);
  protected readonly visible = computed(() => {
    const on = this.on();
    return this.items().filter((i) => on.has(i.layer));
  });
  protected readonly counts = computed(() => {
    const counts = new Map<CalendarLayer, number>();
    for (const i of this.items()) counts.set(i.layer, (counts.get(i.layer) ?? 0) + 1);
    return counts;
  });
  protected readonly backlog = computed(() => this.view$()?.backlog ?? 0);
  protected readonly days = computed(() => groupByDay(this.visible(), this.today()));
  protected readonly byDay = computed(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const i of this.visible()) {
      const key = itemDay(i);
      map.set(key, [...(map.get(key) ?? []), i]);
    }
    return map;
  });

  private scrolled = false;

  constructor() {
    // open on today with a few past days above it
    effect(() => {
      if (this.view$() && !untracked(() => this.scrolled)) {
        this.scrolled = true;
        afterNextRender(() => this.toDay(this.today(), false), { injector: this.injector });
      }
    });
  }

  protected layerOf(item: CalendarItem) {
    return LAYERS.find((l) => l.key === item.layer) ?? LAYERS[0];
  }

  protected toggle(layer: CalendarLayer): void {
    this.on.update((on) => {
      const next = new Set(on);
      if (next.has(layer)) next.delete(layer);
      else next.add(layer);
      return next;
    });
  }

  protected setView(view: 'list' | 'month'): void {
    this.view.set(view);
    if (view === 'list') {
      afterNextRender(() => this.toDay(this.today(), false), { injector: this.injector });
    }
  }

  protected openDay(key: string): void {
    this.view.set('list');
    afterNextRender(() => this.toDay(key, true), { injector: this.injector });
  }

  protected toDay(key: string, smooth: boolean): void {
    const el = document.getElementById(`d-${key}`);
    if (el) {
      const offset = matchMedia('(min-width: 64rem)').matches ? 160 : 220;
      window.scrollTo({
        top: el.getBoundingClientRect().top + window.scrollY - offset,
        behavior: smooth ? 'smooth' : 'auto',
      });
    }
  }

  protected title(item: CalendarItem): string {
    return (item.kind === 'film' ? item.film?.title : item.show?.title) ?? '';
  }

  protected poster(item: CalendarItem): string | null {
    const p = item.kind === 'film' ? item.film?.poster : item.show?.poster;
    return p ? `${TMDB}w92${p}` : null;
  }

  protected code(item: CalendarItem): string {
    return epCode(item.ep);
  }

  protected link(item: CalendarItem): unknown[] {
    if (item.kind === 'film') return ['/films', item.film?.id];
    return item.ep
      ? ['/series', item.show?.id, 'aflevering', item.ep.id]
      : ['/series', item.show?.id];
  }

  protected time(item: CalendarItem): string {
    if (item.allDay) return '';
    return new Date(item.at).toLocaleTimeString(this.language.current(), {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Amsterdam',
    });
  }

  protected dayLabel(key: string): string {
    return new Date(`${key}T12:00:00Z`).toLocaleDateString(this.language.current(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
  }

  protected monthLabel(): string {
    const { year, month } = this.month();
    return new Date(Date.UTC(year, month, 15)).toLocaleDateString(this.language.current(), {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }

  protected earlierLabel(): string {
    return new Date(`${addDays(this.today(), -this.back() - 30)}T12:00:00Z`).toLocaleDateString(
      this.language.current(),
      { day: 'numeric', month: 'long', timeZone: 'UTC' },
    );
  }

  protected aired(item: CalendarItem): boolean {
    return itemDay(item) <= this.today();
  }

  protected seen(item: CalendarItem): boolean {
    return !!item.seen || (!!item.ep && this.seenHere().has(item.ep.id));
  }

  protected canCheckIn(item: CalendarItem): boolean {
    return (
      item.kind !== 'film' && item.layer === 'watching' && this.aired(item) && !this.seen(item)
    );
  }

  protected async checkIn(item: CalendarItem): Promise<void> {
    const ep = item.ep;
    const show = item.show;
    if (!ep || !show) return;
    this.seenHere.update((s) => new Set([...s, ep.id]));
    try {
      await this.checkin.open({
        show,
        ep,
        onUndo: () => this.seenHere.update((s) => new Set([...s].filter((id) => id !== ep.id))),
      });
    } catch (error) {
      this.seenHere.update((s) => new Set([...s].filter((id) => id !== ep.id)));
      throw error;
    }
  }

  protected async wish(item: CalendarItem): Promise<void> {
    const id = item.film?.id;
    if (id == null) return;
    const on = !this.wished().has(id);
    await this.titles.invoke(setTitleState, { id, body: { w: on } });
    this.wished.update((s) => (on ? new Set([...s, id]) : new Set([...s].filter((x) => x !== id))));
  }
}

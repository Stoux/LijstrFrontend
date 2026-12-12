import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { getProfileFilms } from '../../core/api/fn/films/get-profile-films';
import type { ProfileFilmsView, ProfileTitle } from '../../core/api/models';
import { apiContext } from '../../core/http/api-context';
import { Language } from '../../core/i18n/i18n';
import { valueOr } from '../../core/resource';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { TMDB } from '../list/cells';

export type ProfileTab = 'ratings' | 'reviews' | 'diary';
export type ProfileFilter = 'all' | 'scored' | 'seen';
export type ProfileSort = 'recent' | 'score' | 'title' | 'year';

const PAGE = 60;

interface DiaryMonth {
  key: string;
  label: string;
  items: { at: string; partial: boolean; title: ProfileTitle | undefined; id: number }[];
}

/**
 * Someone's films: the numbers, then Cijfers (poster grid), Reviews and Dagboek. Shows only what
 * the viewer may see (the API filters); "% ingevuld" only comes for yourself and co-members.
 */
@Component({
  selector: 'app-profile-films',
  imports: [RouterLink, TranslocoDirective, ShortDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './profile-films.html',
})
export class ProfileFilms {
  readonly username = input.required<string>();
  readonly self = input(false);

  private readonly api = inject(Api);
  protected readonly lang = inject(Language).current;
  protected readonly tmdb = TMDB;

  protected readonly tab = signal<ProfileTab>('ratings');
  protected readonly filter = signal<ProfileFilter>('all');
  protected readonly sort = signal<ProfileSort>('recent');
  protected readonly shown = signal(PAGE);

  protected readonly loaded = resource({
    params: () => this.username(),
    loader: ({ params }) =>
      this.api.invoke(getProfileFilms, { username: params }, apiContext({ inline: ['not_found'] })),
  });
  protected readonly data = computed(() => valueOr(this.loaded, null as ProfileFilmsView | null));
  protected readonly stats = computed(() => this.data()?.stats ?? null);
  protected readonly notFound = computed(() => !!this.loaded.error());

  private readonly titles = computed(() => this.data()?.titles ?? []);
  protected readonly grid = computed(() => {
    const filter = this.filter();
    const list = this.titles().filter((x) =>
      filter === 'scored'
        ? x.s !== null && x.s !== undefined
        : filter === 'seen'
          ? x.a === 'yes'
          : true,
    );
    const by: Record<ProfileSort, (a: ProfileTitle, b: ProfileTitle) => number> = {
      recent: (a, b) => (b.d ?? '').localeCompare(a.d ?? ''),
      score: (a, b) => (b.s ?? -1) - (a.s ?? -1),
      title: (a, b) => a.title.localeCompare(b.title),
      year: (a, b) => (b.year ?? 0) - (a.year ?? 0),
    };
    return list.sort((a, b) => by[this.sort()](a, b) || a.id - b.id);
  });
  protected readonly page = computed(() => this.grid().slice(0, this.shown()));
  protected readonly reviews = computed(() =>
    this.titles()
      .filter((x) => x.r)
      .sort((a, b) => (b.d ?? '').localeCompare(a.d ?? '')),
  );

  protected readonly diary = computed<DiaryMonth[]>(() => {
    const byId = new Map(this.titles().map((x) => [x.id, x]));
    const months = new Map<string, DiaryMonth>();
    const format = new Intl.DateTimeFormat(this.lang(), {
      month: 'long',
      year: 'numeric',
      timeZone: 'Europe/Amsterdam',
    });
    const entries = [...(this.data()?.diary ?? [])]
      .filter((e) => e.precision !== 'none')
      .sort((a, b) => b.at.localeCompare(a.at));
    for (const e of entries) {
      const key = e.at.slice(0, 7);
      const month = months.get(key) ?? { key, label: format.format(new Date(e.at)), items: [] };
      month.items.push({ at: e.at, partial: e.partial, title: byId.get(e.id), id: e.id });
      months.set(key, month);
    }
    return [...months.values()];
  });

  protected setFilter(value: ProfileFilter): void {
    this.filter.set(value);
    this.shown.set(PAGE);
  }

  protected setSort(value: string): void {
    this.sort.set(value as ProfileSort);
    this.shown.set(PAGE);
  }

  protected more(): void {
    this.shown.update((n) => n + PAGE);
  }

  protected format(value: number): string {
    return formatScore(value);
  }

  protected color(value: number): string | null {
    return scoreColor(value);
  }
}

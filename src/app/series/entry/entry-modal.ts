import {
  ChangeDetectionStrategy,
  Component,
  type OnInit,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBookmark, lucideX } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { setTitleState } from '../../core/api/fn/my-titles/set-title-state';
import { TMDB } from '../../films/list/cells';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import { ScoreInput } from '../../shared/ui/score-input';
import { SeriesApi } from '../data/series-api';
import type { SeasonInfo, ShowMeta } from '../data/series-models';
import type { EntryAnswer } from '../show/progress-card';
import {
  type EntrySeason,
  type How,
  type SeasonMap,
  type SeasonMark,
  airYears,
  fill,
  knownEpisodes,
  statesOf,
  summaryOf,
  tvUntil,
  uptoEpisode,
  uptoMatch,
  uptoSeason,
  watchCase,
} from './entry-state';

const MARKS: { mark: SeasonMark; label: string; key: string }[] = [
  { mark: 'all', label: '✓', key: 'markAll' },
  { mark: 'some', label: '~', key: 'markSome' },
  { mark: 'unsure', label: '?', key: 'markUnsure' },
];
const HOWS: How[] = ['all', 'upto', 'ep', 'tv'];

/**
 * "Hele serie in één keer" (seen-lab F · Stappen, locked 24 Nov) as a modal: 1 Gezien? → 2 Hoe
 * ver, per season ✓ ~ ? on a poster strip with "kijk je nog?" only when unclear. Opens with the
 * first answer given (Ja / ? / Nee / Wil from the show page). Score and review follow in the
 * shared log flow.
 */
@Component({
  selector: 'app-entry-modal',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports, ScoreInput],
  providers: [provideIcons({ lucideBookmark, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  templateUrl: './entry-modal.html',
})
export class EntryModal implements OnInit {
  readonly show = input.required<ShowMeta>();
  readonly seasonInfo = input.required<readonly SeasonInfo[]>();
  /** Still airing: "Kijk je nog?" also when you're at the end. */
  readonly running = input(false);
  readonly answer = input<EntryAnswer>('');
  readonly closed = output<void>();
  readonly saved = output<void>();

  private readonly series = inject(SeriesApi);
  private readonly api = inject(Api);
  protected readonly tmdb = TMDB;
  protected readonly marks = MARKS;
  protected readonly hows = HOWS;

  protected readonly seasons = computed<EntrySeason[]>(() =>
    this.seasonInfo()
      .filter((s) => s.n > 0)
      .map((s) => ({
        n: s.n,
        eps: s.aired,
        year: s.airDate ? Number(s.airDate.slice(0, 4)) : null,
      })),
  );
  private readonly posters = computed(
    () => new Map(this.seasonInfo().map((s) => [s.n, s.poster ?? null])),
  );

  /** 1 = Gezien?, 2 = Hoe ver, 3 = Cijfer, 4 = Review; `done` = the saved screen. */
  protected readonly step = linkedSignal<number>(() => (this.answer() === 'yes' ? 2 : 1));
  protected readonly ans = linkedSignal<EntryAnswer>(() => this.answer());
  protected readonly how = signal<How | null>(null);
  // reset only when the show's seasons change, not on every reload of the page behind
  protected readonly map = linkedSignal<number, SeasonMap>({
    source: () => this.seasons().length,
    computation: () => fill(this.seasons(), 'none'),
  });
  protected readonly touched = signal(false);
  protected readonly epSeason = signal(1);
  protected readonly epNumber = signal(1);
  protected readonly tvYear = signal<number | null | undefined>(undefined);
  protected readonly watch = signal<'watching' | 'stopped' | null>(null);
  protected readonly unfollow = signal(false);
  protected readonly done = signal(false);
  protected readonly saving = signal(false);
  protected readonly score = signal<number | null>(null);
  protected readonly review = signal('');
  protected readonly spoiler = signal(false);

  protected readonly years = computed(() => airYears(this.seasons()));
  protected readonly upto = computed(() => uptoMatch(this.seasons(), this.map()));
  protected readonly case = computed(() => watchCase(this.seasons(), this.map(), this.running()));
  protected readonly status = computed<'watching' | 'stopped' | 'done' | null>(() => {
    switch (this.case()) {
      case 'epask':
        return this.watch() ?? 'watching';
      case 'ask':
        return this.watch();
      case 'caughtup':
        return this.unfollow() ? 'stopped' : 'watching';
      case 'done':
        return 'done';
      default:
        return null;
    }
  });
  protected readonly summary = computed(() => summaryOf(this.seasons(), this.map()));
  protected readonly known = computed(() => knownEpisodes(this.seasons(), this.map()));
  protected readonly canSave = computed(
    () =>
      (this.touched() ||
        (this.how() !== null && (this.how() !== 'upto' || this.upto() !== null))) &&
      !(this.case() === 'ask' && !this.watch()),
  );
  protected readonly epOptions = computed(() => {
    const s = this.seasons().find((x) => x.n === this.epSeason());
    return Array.from({ length: s?.eps ?? 0 }, (_, i) => i + 1);
  });
  /** One flex segment per season, width by episodes. */
  protected readonly bar = computed(() => {
    const map = this.map();
    return this.seasons().map((s) => {
      const m = map[s.n] ?? 'none';
      return {
        n: s.n,
        grow: Math.max(1, s.eps),
        mark: m,
        pct: typeof m === 'number' ? (100 * m) / s.eps : 0,
      };
    });
  });

  ngOnInit(): void {
    // ✕ / ? / 🔖 from the show page are the whole answer
    const first = this.answer();
    if (first === 'no' || first === 'unsure' || first === 'want') {
      void this.save();
    }
  }

  protected poster(n: number): string | null {
    const p = this.posters().get(n) ?? this.show().poster;
    return p ? `${TMDB}w185${p}` : null;
  }

  protected isNumber(m: SeasonMark): m is number {
    return typeof m === 'number';
  }

  protected pick(ans: EntryAnswer): void {
    this.ans.set(ans);
    this.how.set(null);
    this.map.set(fill(this.seasons(), 'none'));
    if (ans === 'yes') {
      this.step.set(2);
    } else {
      void this.save();
    }
  }

  protected setHow(how: How): void {
    this.how.set(how);
    this.touched.set(false);
    this.tvYear.set(undefined);
    const seasons = this.seasons();
    if (how === 'all') this.map.set(fill(seasons, 'all'));
    else if (how === 'ep') this.map.set(uptoEpisode(seasons, this.epSeason(), this.epNumber()));
    else if (how === 'tv') this.map.set(tvUntil(seasons, null));
    else this.map.set(fill(seasons, 'none'));
  }

  protected setUpto(n: number): void {
    this.map.set(uptoSeason(this.seasons(), n));
  }

  protected setEp(season: number, episode: number): void {
    this.epSeason.set(season);
    this.epNumber.set(episode);
    this.map.set(uptoEpisode(this.seasons(), season, episode));
  }

  protected setTv(year: number | null): void {
    this.tvYear.set(year);
    this.map.set(tvUntil(this.seasons(), year));
  }

  protected toggle(n: number, mark: SeasonMark): void {
    this.touched.set(true);
    this.map.update((m) => ({ ...m, [n]: m[n] === mark ? 'none' : mark }));
  }

  protected markOn(n: number, mark: SeasonMark): boolean {
    const m = this.map()[n];
    return m === mark || (mark === 'all' && typeof m === 'number');
  }

  /** "Ja, zonder cijfer": counts as seen, straight to the review. */
  protected noScore(): void {
    this.score.set(null);
    this.step.set(4);
  }

  protected format(s: number | null): string {
    return formatScore(s);
  }

  protected scoreColor(s: number | null): string | null {
    return scoreColor(s);
  }

  protected async save(): Promise<void> {
    const id = this.show().id;
    const ans = this.ans();
    this.saving.set(true);
    try {
      if (ans === 'yes') {
        await this.series.seasons(id, { a: 'yes', states: statesOf(this.seasons(), this.map()) });
        const asked = this.case() === 'ask' || this.case() === 'epask';
        if (this.status() === 'stopped') {
          await this.series.settings(id, { status: 'stopped' });
        } else if (asked && this.status() === 'watching') {
          // without dated watches the server would derive "asked", which keeps it out of Up next
          await this.series.settings(id, { status: 'watching' });
        }
        const review = this.review().trim();
        if (this.score() !== null || review) {
          await this.series.log(id, {
            mode: 'new',
            rating: { s: this.score(), review: review || null, spoiler: this.spoiler() },
          });
        }
      } else if (ans === 'want') {
        await this.api.invoke(setTitleState, { id, body: { w: true } });
      } else if (ans === 'no' || ans === 'unsure') {
        await this.api.invoke(setTitleState, { id, body: { a: ans } });
      }
      this.done.set(true);
      this.saved.emit();
    } finally {
      this.saving.set(false);
    }
  }
}

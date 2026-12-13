import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  numberAttribute,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft, lucideCheck, lucidePencil } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Auth } from '../../core/auth/auth';
import { CurrentGroup } from '../../core/auth/current-group';
import { Language } from '../../core/i18n/i18n';
import { orPreloaded } from '../../core/resource';
import { memberColor, TMDB } from '../../films/list/cells';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import type { PersonSeason, SeasonReview as SeasonReviewRow } from '../../core/api/models';
import { plainText } from '../../shared/thread/markdown';
import { ScoreInput } from '../../shared/ui/score-input';
import { SeasonReview } from '../show/season-review';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { SpoilerPrefs } from '../../social/data/spoilers';
import { episodeHeat } from '../calc/series-display';
import { FIXED_REACTIONS, KIND_THUMBS, seasonScore, showsNumber } from '../calc/series-scores';
import { SeriesApi } from '../data/series-api';
import type {
  EpisodeCell,
  EpisodeInfo,
  MyEpisode,
  SeasonDetail,
  ShowDetail,
  UserRef,
} from '../data/series-models';
import { HeatCellView } from '../ui/heat-cell';

interface Who {
  user: UserRef;
  color: string;
  isMe: boolean;
}

/** Someone's note on an episode (their episode comment), as one line. */
interface EpisodeNoteView {
  w: Who;
  ep: EpisodeInfo;
  text: string;
  spoiler: boolean;
}

interface OpinionCard {
  w: Who;
  review: SeasonReviewRow | null;
  notes: EpisodeNoteView[];
}

/**
 * A season (OPEN-QUESTIONS §14): who thought what per episode, the season reviews, the episode
 * list with everyone's take, and "Invullen" to rate episode by episode. Titles, stills and
 * plots of episodes you haven't seen stay hidden until tapped.
 */
@Component({
  selector: 'app-season-page',
  imports: [
    RouterLink,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    ShortDatePipe,
    HeatCellView,
    ScoreInput,
    SeasonReview,
  ],
  providers: [provideIcons({ lucideArrowLeft, lucideCheck, lucidePencil })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './season-page.html',
})
export class SeasonPage {
  readonly id = input.required({ transform: numberAttribute });
  readonly n = input.required({ transform: numberAttribute });
  /** From the route (core/preload.ts). */
  readonly preloaded = input<SeasonDetail>();
  readonly preloadedShow = input<ShowDetail>();

  private readonly api = inject(SeriesApi);
  private readonly auth = inject(Auth);
  private readonly spoilers = inject(SpoilerPrefs);
  protected readonly group = inject(CurrentGroup);
  /** `/series`, or under `/groep/<slug>` on a public group's read-only pages. */
  protected readonly seriesPath = computed(() => `${this.group.base()}/series`);
  protected readonly language = inject(Language);
  protected readonly tmdb = TMDB;
  protected readonly reactions = FIXED_REACTIONS;

  private readonly showRes = resource({
    params: () => ({ id: this.id(), group: this.group.slug() }),
    loader: ({ params }) => this.api.show(params.id, params.group),
  });
  protected readonly seasonRes = resource({
    params: () => ({ id: this.id(), n: this.n(), group: this.group.slug() }),
    loader: ({ params }) => this.api.season(params.id, params.n, params.group),
  });
  protected readonly show = orPreloaded(this.showRes, this.preloadedShow);
  protected readonly season = orPreloaded(this.seasonRes, this.preloaded);
  /** Your episodes, replaced in place by write answers. */
  protected readonly mine = linkedSignal<EpisodeCell[]>(() => this.season()?.mine ?? []);
  protected readonly editing = signal(false);
  /** The episode whose score editor is open in Invullen. */
  protected readonly scoring = signal<number | null>(null);
  protected readonly seasonRating = signal(false);
  protected readonly draft = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly revealed = signal(new Set<string>());

  protected readonly meId = computed(() => this.auth.me()?.id ?? null);

  protected readonly seasons = computed(() => (this.show()?.seasons ?? []).filter((s) => s.n > 0));
  protected readonly who = computed<Who[]>(() => {
    const season = this.season();
    const people = this.show()?.people ?? [];
    const ids = new Set(season?.cells.map((c) => c.u) ?? []);
    const list = people
      .filter((p) => ids.has(p.user.id))
      .map((p) => ({
        user: p.user,
        color: memberColor(p.user.id, p.user.color),
        isMe: p.user.id === this.meId(),
      }));
    return [...list.filter((w) => w.isMe), ...list.filter((w) => !w.isMe)];
  });
  private readonly cellsOf = computed(() => {
    const map = new Map<number, Map<number, SeasonDetail['cells'][number]['rows'][number]>>();
    for (const c of this.season()?.cells ?? []) {
      map.set(c.u, new Map(c.rows.map((r) => [r.e, r])));
    }
    // your own row follows your writes
    const me = this.meId();
    if (me !== null && map.has(me)) {
      const mine = new Map(map.get(me));
      for (const m of this.mine()) {
        mine.set(m.e, { ...m, comment: m.comment || !!mine.get(m.e)?.comment });
      }
      map.set(me, mine);
    }
    return map;
  });
  protected readonly grid = computed(() => {
    const episodes = this.season()?.episodes ?? [];
    const cells = this.cellsOf();
    return this.who().map((w) => ({
      who: w,
      cells: episodes.map((ep) => {
        const r = cells.get(w.user.id)?.get(ep.e);
        return {
          e: ep.e,
          view: episodeHeat({
            seen: !!r?.seen,
            s: r?.s,
            t: r?.t,
            comment: !!r?.comment || !!r?.reactions.length,
          }),
        };
      }),
    }));
  });
  protected readonly imdbRow = computed(() =>
    (this.season()?.episodes ?? []).map((ep) => ({
      e: ep.e,
      view: episodeHeat({ seen: ep.imdb != null, s: ep.imdb }),
    })),
  );
  protected readonly myByE = computed(() => new Map(this.mine().map((m) => [m.e, m])));
  protected readonly seenCount = computed(() => this.mine().filter((m) => m.seen).length);
  protected readonly aired = computed(() => this.season()?.season.aired ?? 0);
  protected readonly myRating = computed(
    () => this.show()?.me?.seasonRatings.find((r) => r.n === this.n())?.rating ?? null,
  );
  protected readonly myScore = computed(() => {
    const mine = this.mine();
    const scores = mine.filter((m) => m.s != null).map((m) => m.s as number);
    return seasonScore(
      this.myRating()?.s,
      scores,
      this.aired(),
      mine.filter((m) => m.t === 1).length,
      mine.filter((m) => m.t === -1).length,
    );
  });
  protected readonly myScoreShown = computed(() => {
    const s = this.myScore();
    return showsNumber(s.kind) ? s.value : null;
  });
  protected readonly needed = computed(() => Math.max(1, Math.ceil(0.25 * this.aired())));
  protected readonly ups = computed(() => this.mine().filter((m) => m.t === 1).length);
  protected readonly seasonDone = computed(
    () => this.aired() > 0 && this.seenCount() >= this.aired(),
  );
  /** Others' season reviews: open once you finished the season, or when your spoiler setting allows. */
  protected readonly reviewsOpen = computed(
    () => this.seasonDone() || !this.spoilers.hides('comments', 'season'),
  );
  protected readonly thumbs = KIND_THUMBS;

  protected readonly tallyOf = computed(
    () => new Map((this.season()?.tally ?? []).map((t) => [t.e, t])),
  );

  /** Their season part from the show page: replies count for the thread. */
  protected personSeason(userId: number): PersonSeason | null {
    const person = this.show()?.people.find((p) => p.user.id === userId);
    return person?.seasons.find((s) => s.n === this.n()) ?? null;
  }

  protected nameOf(id: number): Who | undefined {
    return this.who().find((w) => w.user.id === id);
  }

  protected rowsFor(ep: EpisodeInfo) {
    const cells = this.cellsOf();
    return this.who()
      .map((w) => ({ w, r: cells.get(w.user.id)?.get(ep.e) }))
      .filter((x) => x.r && (x.r.seen || x.r.s != null || x.r.t || x.r.reactions.length));
  }

  /** Meningen: everyone with a season review or an episode note, you first. */
  protected readonly cards = computed<OpinionCard[]>(() => {
    const season = this.season();
    if (!season) return [];
    return this.who().flatMap((w) => {
      const review = season.reviews.find((r) => r.user.id === w.user.id) ?? null;
      const notes = season.episodes.flatMap((ep) =>
        this.notesOf(ep).filter((n) => n.w.user.id === w.user.id),
      );
      return review || notes.length ? [{ w, review, notes }] : [];
    });
  });
  private readonly tabs = signal<ReadonlyMap<number, 'season' | 'eps'>>(new Map());

  /** The season review when there is one, else the episodes. */
  protected tabOf(c: OpinionCard): 'season' | 'eps' {
    return this.tabs().get(c.w.user.id) ?? (c.review ? 'season' : 'eps');
  }

  protected setTab(c: OpinionCard, tab: 'season' | 'eps'): void {
    this.tabs.update((m) => new Map(m).set(c.w.user.id, tab));
  }

  /** The first note on an episode, in the people order (you first). */
  protected noteFor(ep: EpisodeInfo): EpisodeNoteView | null {
    for (const x of this.notesOf(ep)) return x;
    return null;
  }

  /** Every note on an episode, plain text. */
  protected notesOf(ep: EpisodeInfo): EpisodeNoteView[] {
    const cells = this.season()?.cells ?? [];
    return this.who().flatMap((w) => {
      const note = cells.find((c) => c.u === w.user.id)?.rows.find((r) => r.e === ep.e)?.note;
      return note ? [{ w, ep, text: plainText(note.text), spoiler: note.spoiler }] : [];
    });
  }

  /** Past where you are, or marked spoiler: closed until tapped (yours never). */
  protected noteHidden(ep: EpisodeInfo, n: EpisodeNoteView): boolean {
    if (n.w.isMe || this.revealed().has(`n${ep.e}`)) return false;
    return n.spoiler || !this.seen(ep.e);
  }

  protected seen(e: number): boolean {
    return !!this.myByE().get(e)?.seen;
  }

  protected hidden(ep: EpisodeInfo): boolean {
    return !this.seen(ep.e) && !this.revealed().has(`e${ep.e}`);
  }

  protected reveal(key: string): void {
    this.revealed.update((s) => new Set([...s, key]));
  }

  protected score(s: number | null | undefined): string {
    return formatScore(s);
  }

  protected color(s: number | null | undefined): string | null {
    return scoreColor(s);
  }

  protected async markSeen(ep: EpisodeInfo): Promise<void> {
    this.patch(ep, (await this.api.checkin(ep.id)).mine);
  }

  protected async thumb(ep: EpisodeInfo, t: 1 | -1): Promise<void> {
    const current = this.myByE().get(ep.e)?.t ?? null;
    this.patch(ep, await this.api.episodeOpinion(ep.id, { t: current === t ? null : t }));
  }

  protected openScore(e: number, current: number | null): void {
    this.draft.set(current);
    this.scoring.set(this.scoring() === e ? null : e);
  }

  protected async rate(ep: EpisodeInfo, s: number | null): Promise<void> {
    this.patch(ep, await this.api.episodeOpinion(ep.id, { s }));
    this.scoring.set(null);
  }

  protected openSeasonRating(): void {
    this.scoring.set(null);
    this.draft.set(this.myRating()?.s ?? this.myScoreShown() ?? null);
    this.seasonRating.set(true);
  }

  /** Your own season score; an existing review stays as it is. */
  protected async rateSeason(s: number | null): Promise<void> {
    const current = this.myRating();
    this.saving.set(true);
    try {
      await this.api.log(this.id(), {
        mode: current ? 'edit' : 'new',
        rating: { s, review: current?.review ?? null, spoiler: current?.spoiler ?? false },
        season: this.n(),
      });
      this.seasonRating.set(false);
      this.showRes.reload();
    } finally {
      this.saving.set(false);
    }
  }

  protected async react(ep: EpisodeInfo, emoji: string): Promise<void> {
    const on = !this.myByE().get(ep.e)?.reactions.includes(emoji);
    this.patch(ep, await this.api.reaction(ep.id, emoji, on));
  }

  private patch(ep: EpisodeInfo, next: MyEpisode): void {
    this.mine.update((list) => {
      const prev = list.find((m) => m.e === ep.e);
      const cell: EpisodeCell = {
        e: ep.e,
        seen: next.seen,
        s: next.s,
        t: next.t,
        reactions: next.reactions,
        comment: prev?.comment ?? false,
      };
      return [...list.filter((m) => m.e !== ep.e), cell].sort((a, b) => a.e - b.e);
    });
  }
}

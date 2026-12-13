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
import {
  lucideArrowLeft,
  lucideCheck,
  lucideChevronLeft,
  lucideChevronRight,
} from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Auth } from '../../core/auth/auth';
import { CurrentGroup } from '../../core/auth/current-group';
import { Language } from '../../core/i18n/i18n';
import { orPreloaded } from '../../core/resource';
import { TMDB, memberColor } from '../../films/list/cells';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import { Thread } from '../../shared/thread/thread';
import { SpoilerPrefs } from '../../social/data/spoilers';
import { ScoreInput } from '../../shared/ui/score-input';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { epCode, episodeHeat } from '../calc/series-display';
import { FIXED_REACTIONS } from '../calc/series-scores';
import { SeriesApi } from '../data/series-api';
import type { EpisodeCell, EpisodeDetail, ShowDetail } from '../data/series-models';

/** Your take on the episode: the page's cell, then each write's answer. */
type MyEpisodeView = Pick<EpisodeCell, 'seen' | 's' | 't' | 'reactions'>;
import { HeatCellView } from '../ui/heat-cell';

/**
 * An episode (OPEN-QUESTIONS §15): who saw it and what they thought, the comments, and "Jouw
 * aflevering" inline (its home; elsewhere "SxEy gezien" opens the check-in sheet). Still, title,
 * plot and comments stay hidden until you've seen it or tap them.
 */
@Component({
  selector: 'app-episode-page',
  imports: [
    RouterLink,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    ShortDatePipe,
    HeatCellView,
    ScoreInput,
    Thread,
  ],
  providers: [
    provideIcons({ lucideArrowLeft, lucideCheck, lucideChevronLeft, lucideChevronRight }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './episode-page.html',
})
export class EpisodePage {
  readonly id = input.required({ transform: numberAttribute });
  readonly ep = input.required({ transform: numberAttribute });
  /** From the route (core/preload.ts). */
  readonly preloaded = input<EpisodeDetail>();
  readonly preloadedShow = input<ShowDetail>();

  private readonly api = inject(SeriesApi);
  private readonly auth = inject(Auth);
  protected readonly group = inject(CurrentGroup);
  /** `/series`, or under `/groep/<slug>` on a public group's read-only pages. */
  protected readonly seriesPath = computed(() => `${this.group.base()}/series`);
  protected readonly language = inject(Language);
  protected readonly tmdb = TMDB;
  protected readonly reactions = FIXED_REACTIONS;

  protected readonly res = resource({
    params: () => ({ id: this.ep(), group: this.group.slug() }),
    loader: ({ params }) => this.api.episode(params.id, params.group),
  });
  protected readonly d = orPreloaded(this.res, this.preloaded);
  private readonly seasonRes = resource({
    params: () => {
      const d = this.d();
      return d ? { id: this.id(), n: d.episode.s, group: this.group.slug() } : undefined;
    },
    loader: ({ params }) => this.api.season(params.id, params.n, params.group),
  });
  private readonly showRes = resource({
    params: () => ({ id: this.id(), group: this.group.slug() }),
    loader: ({ params }) => this.api.show(params.id, params.group),
  });
  private readonly showData = orPreloaded(this.showRes, this.preloadedShow);
  protected readonly showTitle = computed(() => this.showData()?.title.title ?? '');

  protected readonly mine = linkedSignal<MyEpisodeView | null>(() => this.d()?.mine ?? null);
  /** The score being picked, starting from your current one. */
  protected readonly draft = linkedSignal(() => this.mine()?.s ?? null);
  protected readonly revealed = signal(false);

  protected readonly meId = computed(() => this.auth.me()?.id ?? null);
  protected readonly seen = computed(() => !!this.mine()?.seen);
  protected readonly open = computed(() => this.seen() || this.revealed());
  /** Your spoiler settings decide what an unseen episode hides (Instellingen › Spoilers). */
  protected readonly spoilers = inject(SpoilerPrefs);
  protected readonly stillOpen = computed(
    () => this.open() || !this.spoilers.hides('stills', 'episode'),
  );
  protected readonly titleOpen = computed(
    () => this.open() || !this.spoilers.hides('titles', 'episode'),
  );
  protected readonly plotOpen = computed(
    () => this.open() || !this.spoilers.hides('plots', 'episode'),
  );
  protected readonly ratingsOpen = computed(
    () => this.open() || !this.spoilers.hides('ratings', 'episode'),
  );
  protected readonly reactionsOpen = computed(
    () => this.open() || !this.spoilers.hides('reactions', 'episode'),
  );
  protected readonly code = computed(() => {
    const d = this.d();
    return d ? epCode({ s: d.episode.s, e: d.episode.e }) : '';
  });
  protected readonly neighbours = computed(() => {
    const episodes = this.seasonRes.hasValue() ? (this.seasonRes.value()?.episodes ?? []) : [];
    const i = episodes.findIndex((e) => e.id === this.ep());
    return {
      prev: episodes[i - 1]?.id ?? null,
      next: i >= 0 ? (episodes[i + 1]?.id ?? null) : null,
    };
  });
  protected readonly people = computed(() => {
    const me = this.meId();
    return (this.d()?.people ?? [])
      .map((p) => {
        const isMe = p.user.id === me;
        const m = isMe ? this.mine() : null;
        const row = m ? { ...p, seen: m.seen, s: m.s, t: m.t, reactions: m.reactions } : p;
        return {
          ...row,
          isMe,
          color: memberColor(p.user.id, p.user.color),
          view: episodeHeat({ seen: row.seen, s: row.s, t: row.t, comment: row.comments > 0 }),
        };
      })
      .sort((a, b) => Number(b.isMe) - Number(a.isMe));
  });
  protected readonly watched = computed(() => this.people().filter((p) => p.seen));
  protected readonly notYet = computed(() =>
    this.people()
      .filter((p) => !p.seen && !p.isMe)
      .map((p) => p.user.displayName.split(' ')[0]),
  );
  protected readonly opinions = computed(() =>
    this.people().filter(
      (p) => !p.isMe && (p.s != null || p.t || p.reactions.length || p.comments),
    ),
  );
  protected score(s: number | null | undefined): string {
    return formatScore(s);
  }

  protected color(s: number | null | undefined): string | null {
    return scoreColor(s);
  }

  protected async markSeen(): Promise<void> {
    this.mine.set((await this.api.checkin(this.ep())).mine);
  }

  protected async rate(s: number | null): Promise<void> {
    this.mine.set(await this.api.episodeOpinion(this.ep(), { s }));
  }

  protected async thumb(t: 1 | -1): Promise<void> {
    const current = this.mine()?.t ?? null;
    this.mine.set(await this.api.episodeOpinion(this.ep(), { t: current === t ? null : t }));
  }

  protected async react(emoji: string): Promise<void> {
    const on = !this.mine()?.reactions.includes(emoji);
    this.mine.set(await this.api.reaction(this.ep(), emoji, on));
  }

  protected async extraReaction(value: string): Promise<void> {
    const emoji = value.trim();
    if (emoji) {
      await this.react(emoji);
    }
  }
}

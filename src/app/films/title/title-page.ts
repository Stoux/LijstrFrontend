import { LowerCasePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  numberAttribute,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { DomSanitizer, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideBookmark,
  lucideCheck,
  lucideChevronDown,
  lucideList,
  lucidePencil,
  lucidePlay,
  lucideX,
} from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { addToGroupList } from '../../core/api/fn/films/add-to-group-list';
import { removeFromGroupList } from '../../core/api/fn/films/remove-from-group-list';
import { addListItem } from '../../core/api/fn/lists/add-list-item';
import { removeListItem } from '../../core/api/fn/lists/remove-list-item';
import { getTitle } from '../../core/api/fn/titles/get-title';
import type {
  Answer,
  MyTitle,
  PersonOpinion,
  ProviderOffer,
  StateRequest,
  TitleDetail,
  UserRef,
} from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { CurrentGroup } from '../../core/auth/current-group';
import { apiContext } from '../../core/http/api-context';
import { Language } from '../../core/i18n/i18n';
import { Notifier } from '../../core/notify/notifier';
import { Preload } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { delta, formatScore, scoreColor } from '../../shared/calc/scores';
import { Avatar } from '../../shared/ui/avatar';
import { RelativeTimePipe } from '../../shared/ui/relative-time.pipe';
import { ServerBadge } from '../../shared/server/server-badge';
import { ScoreBadge, ScoreDelta } from '../../shared/ui/score-badge';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { TitleWrites, withState } from '../../shared/titles/title-writes';
import { TMDB } from '../list/cells';
import { OpinionCard, stateKey } from './opinion-card';
import { Thread } from '../../shared/thread/thread';
import { TitleTimeline } from './timeline';
import { titleContext } from './title.preload';

export type TitleTab = 'opinions' | 'discussion' | 'info' | 'timeline';

const OFFERS = ['flatrate', 'free', 'ads', 'rent', 'buy'];

/**
 * A film's page: hero, the group's numbers and people, then one card per person with threads,
 * the discussion and the timeline. The same component fills the overlay on the films list.
 */
@Component({
  selector: 'app-title-page',
  imports: [
    NgTemplateOutlet,
    LowerCasePipe,
    RouterLink,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    Avatar,
    RelativeTimePipe,
    ShortDatePipe,
    ScoreBadge,
    ScoreDelta,
    ServerBadge,
    OpinionCard,
    Thread,
    TitleTimeline,
  ],
  providers: [
    provideIcons({
      lucideBookmark,
      lucideCheck,
      lucideChevronDown,
      lucideList,
      lucidePencil,
      lucidePlay,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './title-page.html',
})
export class TitlePage {
  readonly id = input.required({ transform: numberAttribute });
  /** Shown on top of the list: no document title, no own scroll handling. */
  readonly overlay = input(false);
  /** From the route (core/preload.ts): the first render has the page's data. */
  readonly preloaded = input<TitleDetail>();

  private readonly api = inject(Api);
  private readonly preload = inject(Preload);
  private readonly auth = inject(Auth);
  private readonly writes = inject(TitleWrites);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly group = inject(CurrentGroup);
  protected readonly lang = inject(Language).current;
  protected readonly tmdb = TMDB;

  protected readonly detail = resource({
    params: () => ({ id: this.id(), group: this.group.slug() ?? undefined }),
    loader: ({ params }) => this.preload.take(getTitle, params, titleContext()),
  });
  protected readonly data = computed(() => valueOr(this.detail, null) ?? this.first());
  /** The route's data, only while it's for the title on screen. */
  private readonly first = computed(() => {
    const pre = this.preloaded();
    return pre?.title.id === this.id() ? pre : null;
  });
  protected readonly meta = computed(() => this.data()?.title ?? null);
  protected readonly people = computed(() => this.data()?.people ?? []);
  protected readonly notFound = computed(() => !!this.detail.error());

  /** Your state: from the page load, then every write (here or in the log flow) replaces it. */
  protected readonly me = linkedSignal<MyTitle | null>(() => this.data()?.me ?? null);
  protected readonly mine = computed(() => this.me()?.rating?.s ?? null);
  protected readonly meState = computed(() => {
    const me = this.me();
    return me ? stateKey({ a: me.a, w: me.w, s: me.rating?.s }) : 'none';
  });
  protected readonly meId = computed(() => this.auth.me()?.id ?? null);
  protected readonly meUser = computed(() => this.auth.me());
  protected readonly canWrite = computed(() => this.auth.can('movies'));

  protected readonly scored = computed(() => this.people().filter((p) => p.s != null));
  protected readonly withThreads = computed(() =>
    this.people().filter((p) => p.review || p.replies),
  );

  protected readonly users = computed(() => {
    const map = new Map<number, UserRef>(this.people().map((p) => [p.user.id, p.user]));
    const me = this.auth.me();
    if (me) {
      map.set(me.id, {
        id: me.id,
        username: me.username,
        displayName: me.displayName,
        initials: me.initials,
      });
    }
    return map;
  });

  protected readonly tab = signal<TitleTab>('opinions');
  protected readonly discussionCount = signal<number | null>(null);
  protected readonly overviewOpen = signal(false);
  protected readonly listMenu = signal(false);
  protected readonly trailerOpen = signal(false);

  /** On the group list, as the page knows it (optimistic toggle). */
  protected readonly onList = linkedSignal(() => {
    const slug = this.group.slug();
    return this.data()?.lists.find((l) => l.group.slug === slug)?.onList ?? false;
  });

  /** Your own lists (and group lists you may edit) with "already on it", optimistic toggles. */
  protected readonly myLists = linkedSignal(() => this.data()?.myLists ?? []);

  protected readonly year = computed(() => this.meta()?.year ?? null);
  protected readonly runtime = computed(() => {
    const minutes = this.meta()?.runtime;
    return minutes ? `${Math.floor(minutes / 60)}u ${minutes % 60}m` : null;
  });
  protected readonly directors = computed(() =>
    (this.meta()?.crew ?? []).filter((c) => c.job === 'Director'),
  );
  protected readonly writers = computed(() =>
    (this.meta()?.crew ?? []).filter((c) => c.job !== 'Director'),
  );
  protected readonly offers = computed(() => {
    const groups = new Map<string, ProviderOffer[]>();
    for (const p of this.meta()?.providers ?? []) {
      groups.set(p.offer, [...(groups.get(p.offer) ?? []), p]);
    }
    return OFFERS.filter((o) => groups.has(o)).map((offer) => ({
      offer,
      providers: groups.get(offer) ?? [],
    }));
  });
  protected readonly trailer = computed(() => {
    const videos = this.meta()?.videos ?? [];
    return videos.find((v) => v.kind === 'Trailer' && v.official) ?? videos[0] ?? null;
  });
  protected readonly trailerUrl = computed(() => {
    const key = this.trailer()?.key;
    return key
      ? this.sanitizer.bypassSecurityTrustResourceUrl(
          `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1`,
        )
      : null;
  });

  constructor() {
    effect(() => {
      const change = this.writes.changed();
      if (change && change.titleId === untracked(this.id)) {
        untracked(() => this.me.set(change.my));
      }
    });
    const title = inject(Title);
    effect(() => {
      const meta = this.meta();
      if (meta && !this.overlay()) {
        title.setTitle(`${meta.title} · Lijstr`);
      }
    });
  }

  protected percent(value: number | null | undefined): string {
    return value === null || value === undefined ? '–' : `${value}%`;
  }

  protected scoreColor(score: number): string | null {
    return scoreColor(score);
  }

  protected format(score: number | null | undefined): string {
    return formatScore(score);
  }

  protected diff(p: PersonOpinion): number | null {
    return delta(p.s, this.mine());
  }

  protected stateOf(p: PersonOpinion): string {
    return stateKey(p);
  }

  /** From the summary card to someone's card. */
  protected goTo(userId: number): void {
    this.tab.set('opinions');
    requestAnimationFrame(() =>
      document
        .getElementById(`op-${userId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    );
  }

  protected answer(a: Answer): void {
    this.setState({ a });
  }

  protected toggleWant(): void {
    this.setState({ w: !this.me()?.w });
  }

  private setState(body: StateRequest): void {
    const previous = this.me();
    const base: MyTitle = previous ?? {
      titleId: this.id(),
      a: 'none',
      w: false,
      noScoreOk: false,
      earlier: [],
      watches: [],
    };
    const optimistic = withState(base, body);
    this.me.set(optimistic);
    void this.writes.setState(this.id(), body, optimistic, previous);
  }

  protected async toggleList(): Promise<void> {
    const slug = this.group.slug();
    if (!slug) {
      return;
    }
    const was = this.onList();
    this.onList.set(!was);
    try {
      const call = was ? removeFromGroupList : addToGroupList;
      await this.api.invoke(call, { slug, titleId: this.id() }, apiContext({ quiet: true }));
    } catch {
      this.onList.set(was);
      this.notifier.error(this.transloco.translate('writes.failed'));
    }
  }

  protected async toggleMyList(listId: number): Promise<void> {
    const was = this.myLists().find((l) => l.id === listId)?.onList ?? false;
    const flip = (on: boolean) =>
      this.myLists.update((lists) =>
        lists.map((l) => (l.id === listId ? { ...l, onList: on } : l)),
      );
    flip(!was);
    try {
      const context = apiContext({ quiet: true });
      if (was) {
        await this.api.invoke(removeListItem, { id: listId, titleId: this.id() }, context);
      } else {
        await this.api.invoke(addListItem, { id: listId, body: { titleId: this.id() } }, context);
      }
    } catch {
      flip(was);
      this.notifier.error(this.transloco.translate('writes.failed'));
    }
  }
}

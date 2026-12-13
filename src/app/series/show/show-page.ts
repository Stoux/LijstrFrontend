import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCalendar, lucideChevronDown, lucideEllipsis, lucideList } from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { Api } from '../../core/api/api';
import { orPreloaded } from '../../core/resource';
import { addToGroupList } from '../../core/api/fn/films/add-to-group-list';
import { removeFromGroupList } from '../../core/api/fn/films/remove-from-group-list';
import { addListItem } from '../../core/api/fn/lists/add-list-item';
import { removeListItem } from '../../core/api/fn/lists/remove-list-item';
import { Auth } from '../../core/auth/auth';
import { apiContext } from '../../core/http/api-context';
import { CurrentGroup } from '../../core/auth/current-group';
import { Language } from '../../core/i18n/i18n';
import { Notifier } from '../../core/notify/notifier';
import { TMDB } from '../../films/list/cells';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import { ServerBadge } from '../../shared/server/server-badge';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { SpoilerPrefs } from '../../social/data/spoilers';
import { deltaText, epCode, progressLine } from '../calc/series-display';
import { seriesScore } from '../calc/series-scores';
import { Checkin } from '../checkin/checkin';
import { CheckinSheet } from '../checkin/checkin-sheet';
import { SeriesApi } from '../data/series-api';
import { EntryModal } from '../entry/entry-modal';
import type { Ep, MyShow, ShowDetail, ShowStatus } from '../data/series-models';
import { ShowStore } from '../data/show-store';
import { SeasonBar } from '../ui/season-bar';
import { ShowHeatmap } from './heatmap';
import { OrderDialog } from './order-dialog';
import { ShowPersonCard } from './person-card';
import { type EntryAnswer, ShowProgressCard } from './progress-card';
import { ShowDiscussion } from './show-discussion';
import { ShowTimeline } from './show-timeline';
import { type PersonView, peopleOf } from './show-view';

export type ShowTab = 'men' | 'sea' | 'dis' | 'tl' | 'info';
const WIDE = '(min-width: 64rem)';

/**
 * The show page (OPEN-QUESTIONS §11): opens on Meningen with "Wie vond wat"; Seizoenen,
 * Discussie, Tijdlijn and (mobile) Info as tabs. Your own line on top, everyone's in the summary.
 */
@Component({
  selector: 'app-show-page',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    HlmDropdownMenuImports,
    ShortDatePipe,
    SeasonBar,
    ShowHeatmap,
    ShowPersonCard,
    ShowProgressCard,
    ShowDiscussion,
    ShowTimeline,
    OrderDialog,
    CheckinSheet,
    EntryModal,
    ServerBadge,
  ],
  providers: [provideIcons({ lucideCalendar, lucideChevronDown, lucideEllipsis, lucideList })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './show-page.html',
})
export class ShowPage {
  readonly id = input.required<number>();
  /** From the route (core/preload.ts). */
  readonly preloaded = input<ShowDetail>();

  private readonly api = inject(SeriesApi);
  private readonly raw = inject(Api);
  private readonly auth = inject(Auth);
  private readonly store = inject(ShowStore);
  private readonly router = inject(Router);
  private readonly checkinSheet = inject(Checkin);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  private readonly spoilers = inject(SpoilerPrefs);
  protected readonly group = inject(CurrentGroup);
  protected readonly language = inject(Language);
  protected readonly tmdb = TMDB;

  protected readonly detail = resource({
    params: () => ({ id: this.id(), group: this.group.slug() }),
    loader: ({ params }) => this.api.show(params.id, params.group),
  });
  protected readonly d = orPreloaded(this.detail, this.preloaded);
  /** Yours, replaced right away by write answers; a reload follows in the background. */
  protected readonly me = linkedSignal<MyShow | null>(() => this.d()?.me ?? null);
  /** On your group's list; flipped at once, put back when the write fails. */
  protected readonly onList = linkedSignal(() => {
    const slug = this.group.slug();
    return this.d()?.lists.find((l) => l.group.slug === slug)?.onList ?? false;
  });
  /** Your own lists (and the group lists you can edit), flipped at once like the group list. */
  protected readonly myLists = linkedSignal(() => this.d()?.myLists ?? []);

  protected readonly tab = signal<ShowTab>('men');
  protected readonly wide = signal(matchMedia(WIDE).matches);
  protected readonly orderOpen = signal(false);
  protected readonly overviewOpen = signal(false);
  protected readonly flash = signal<number | null>(null);
  /** The series entry flow (seen-lab F) with its first answer, opened from the quick answers. */
  protected readonly entry = signal<EntryAnswer | null>(null);

  protected readonly meId = computed(() => this.auth.me()?.id ?? null);
  protected readonly people = computed<PersonView[]>(() => {
    const d = this.d();
    return d ? peopleOf(d, this.meId(), this.me(), this.spoilers.hides('comments', 'season')) : [];
  });
  protected readonly others = computed(() => this.people().filter((p) => !p.isMe));
  protected readonly peopleRefs = computed(() => this.people().map((p) => p.user));
  protected readonly tabs = computed<{ id: ShowTab; n: number | null }[]>(() => [
    { id: 'men', n: this.people().length },
    { id: 'sea', n: this.seasons().length },
    { id: 'dis', n: null },
    { id: 'info', n: null },
    { id: 'tl', n: null },
  ]);
  protected readonly mePerson = computed(() => this.people().find((p) => p.isMe) ?? null);
  protected readonly seasons = computed(() => (this.d()?.seasons ?? []).filter((s) => s.n > 0));
  /** `/series`, or under `/groep/<slug>` on a public group's read-only pages. */
  protected readonly seriesPath = computed(() => `${this.group.base()}/series`);
  protected readonly networkNames = computed(() =>
    (this.d()?.networks ?? []).map((n) => n.name).join(', '),
  );
  /** What's on the server per season comes with the backend's availability; until then none. */
  protected readonly requestSeasons = computed(() =>
    this.seasons().map((s) => ({ n: s.n, present: false })),
  );
  protected readonly hasSpecials = computed(() => (this.d()?.seasons ?? []).some((s) => s.n === 0));
  protected readonly widths = computed(() => this.seasons().map((s) => s.aired));
  protected readonly imdbCells = computed(
    () => this.d()?.heat.find((h) => h.u == null)?.cells ?? null,
  );
  protected readonly reach = computed(() => {
    const p = this.me()?.progress;
    return !p ? 0 : p.tier === 'done' ? 999 : (p.last?.s ?? 0);
  });
  protected readonly watchingNow = computed(
    () =>
      this.others().filter((p) => p.started && p.p.tier !== 'done' && p.p.status !== 'stopped')
        .length,
  );
  protected readonly myCalculated = computed(() => {
    const cells = this.mePerson()?.cells ?? [];
    return seriesScore(
      null,
      cells.map((c) => ({ value: c.score ?? null, kind: c.k })),
    ).value;
  });
  protected readonly groupLine = computed(() => {
    const t = this.d()?.totals;
    return t?.groupN && t.groupAvg != null
      ? this.transloco.translate('series.show.mine.groupLine', {
          n: t.groupN,
          s: formatScore(t.groupAvg),
        })
      : null;
  });
  protected readonly nextAir = computed(() => this.store.recordById(this.id())?.nextAir ?? null);
  protected readonly years = computed(() => {
    const d = this.d();
    if (!d) return '';
    const start = d.title.year ?? '';
    if (d.status === 'returning') return `${start}–`;
    const last = this.seasons().at(-1)?.airDate?.slice(0, 4);
    return last && String(start) !== last ? `${start}–${last}` : String(start);
  });
  protected readonly totalEpisodes = computed(() =>
    this.seasons().reduce((n, s) => n + s.aired, 0),
  );
  protected readonly streams = computed(() =>
    (this.d()?.title.providers ?? []).filter((p) => p.offer === 'flatrate').slice(0, 6),
  );
  protected readonly seasonAvg = computed(() => {
    const d = this.d();
    const out = new Map<number, number | null>();
    for (const s of this.seasons()) {
      const scores = (d?.heat ?? [])
        .filter((h) => h.u != null)
        .map((h) => h.cells.find((c) => c.n === s.n))
        .filter((c) => c && c.score != null && c.k >= 1 && c.k <= 3)
        .map((c) => c?.score as number);
      out.set(s.n, scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null);
    }
    return out;
  });

  constructor() {
    const media = matchMedia(WIDE);
    const onMedia = () => {
      this.wide.set(media.matches);
      if (media.matches && this.tab() === 'info') this.tab.set('men');
    };
    media.addEventListener('change', onMedia);
    inject(DestroyRef).onDestroy(() => media.removeEventListener('change', onMedia));
  }

  protected score(s: number | null | undefined): string {
    return formatScore(s);
  }

  protected color(s: number | null | undefined): string | null {
    return scoreColor(s);
  }

  protected delta(d: number): string {
    return deltaText(d);
  }

  protected code(ep: Pick<Ep, 's' | 'e'> | null | undefined): string {
    return epCode(ep);
  }

  protected lineOf(p: PersonView) {
    const l = progressLine(p.p);
    return { key: l.key, at: 'text' in l ? l.text : '' };
  }

  protected mySeasonPct(n: number): number {
    return this.mePerson()?.cells?.find((c) => c.n === n)?.seenPct ?? 0;
  }

  protected setTab(tab: ShowTab): void {
    this.tab.set(tab);
  }

  /** Summary row tap: to that person's card on Meningen, flashed. */
  protected go(person: PersonView): void {
    this.tab.set('men');
    requestAnimationFrame(() => {
      document
        .getElementById(`rv-${person.user.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      this.flash.set(person.user.id);
      setTimeout(() => this.flash.set(null), 1400);
    });
  }

  protected async checkin(event: { ep: Ep; run: boolean }): Promise<void> {
    const title = this.d()?.title;
    const before = this.me();
    const result = await this.checkinSheet.open({
      show: { id: this.id(), title: title?.title ?? '', poster: title?.poster },
      ep: event.ep,
      run: event.run,
      onUndo: () => {
        this.me.set(before);
        if (before) this.store.patchProgress(this.id(), before.progress);
        this.detail.reload();
      },
    });
    this.me.update((me) =>
      !me
        ? me
        : event.run && me.run
          ? { ...me, run: { ...me.run, progress: result.progress } }
          : { ...me, a: 'yes', progress: result.progress, upNext: result.upNext ?? null },
    );
    if (!event.run) {
      this.store.patchProgress(this.id(), result.progress);
    }
    this.store.stale();
    this.detail.reload();
  }

  protected async begin(): Promise<void> {
    const group = this.group.slug();
    const first = (await this.api.season(this.id(), 1, group)).episodes[0];
    if (first) {
      await this.checkin({ ep: { id: first.id, s: 1, e: first.e }, run: false });
    }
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
      await this.raw.invoke(call, { slug, titleId: this.id() }, apiContext({ quiet: true }));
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
        await this.raw.invoke(removeListItem, { id: listId, titleId: this.id() }, context);
      } else {
        await this.raw.invoke(addListItem, { id: listId, body: { titleId: this.id() } }, context);
      }
    } catch {
      flip(was);
      this.notifier.error(this.transloco.translate('writes.failed'));
    }
  }

  protected async setStatus(status: ShowStatus | null): Promise<void> {
    const me = await this.api.settings(this.id(), { status });
    this.me.set(me);
    this.store.patchProgress(this.id(), me.progress);
    this.store.stale();
    this.detail.reload();
  }

  protected async setSpecials(on: boolean): Promise<void> {
    this.me.set(await this.api.settings(this.id(), { includeSpecials: on ? 'on' : 'off' }));
    this.detail.reload();
  }

  protected async rewatch(start: boolean): Promise<void> {
    const me = start
      ? await this.api.startRewatch(this.id())
      : await this.api.endRewatch(this.id());
    this.me.set(me);
    this.store.stale();
    this.notifier.success(
      this.transloco.translate(start ? 'series.show.rewatchStarted' : 'series.show.rewatchEnded'),
    );
  }

  protected openSeason(n: number): void {
    void this.router.navigate([this.seriesPath(), this.id(), 'seizoen', n]);
  }

  protected openEntry(answer: EntryAnswer): void {
    this.entry.set(answer);
  }

  /** The page refreshes once the modal closes, so it doesn't change under it. */
  protected entrySaved(): void {
    this.entryDirty = true;
  }

  protected entryClosed(): void {
    this.entry.set(null);
    if (this.entryDirty) {
      this.entryDirty = false;
      this.store.stale();
      this.detail.reload();
    }
  }

  private entryDirty = false;
}

import { Location } from '@angular/common';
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
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideEye, lucideUsers } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { getShow } from '../../core/api/fn/series/get-show';
import { logShow } from '../../core/api/fn/series/log-show';
import { getMyTitle } from '../../core/api/fn/my-titles/get-my-title';
import { getTitle } from '../../core/api/fn/titles/get-title';
import type { LogMode, LogRequest, ShowLogRequest, WatchRequest } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { CurrentGroup } from '../../core/auth/current-group';
import { apiContext } from '../../core/http/api-context';
import { Language } from '../../core/i18n/i18n';
import { valueOr } from '../../core/resource';
import { TITLE_PATH, type TitleKind } from '../titles/title-path';
import { TitleWrites } from '../titles/title-writes';
import { Avatar } from '../ui/avatar';
import { ScoreBadge } from '../ui/score-badge';
import { ImportHintLine } from '../ui/import-hint';
import { ScoreInput } from '../ui/score-input';
import { ShortDatePipe } from '../ui/short-date.pipe';
import { TMDB } from '../ui/tmdb';
import { type LogData, filmLogData, optionalNumber, showLogData } from './log-data';

export type When = 'now' | 'date' | 'undated';
/** Stored as `whereKind`; labels live in i18n. */
export const WHERE = ['cinema', 'netflix', 'prime', 'tv', 'download', 'other'] as const;

/** "2026-12-12" in Amsterdam, for the date input and "Vandaag". */
function todayIso(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
}

/**
 * The shared log / rate flow (`kind` from the route data): score with the watch line on top, then
 * an optional review. Rated before: "Aanpassen" (same viewing, overwrite) or "Opnieuw gezien" (new
 * version, the old one goes to Eerder beoordeeld), and "Ongewijzigd" keeps your score for a
 * rewatch. Series have no watch line (watches come per episode) and rate the whole series, one
 * season (`?s=N`) or "cijfer tot nu" when stopping (`?stop=1`). Needs `logScope` in the route's
 * providers.
 */
@Component({
  selector: 'app-log-page',
  imports: [
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    Avatar,
    ScoreBadge,
    ImportHintLine,
    ScoreInput,
    ShortDatePipe,
  ],
  providers: [provideIcons({ lucideEye, lucideUsers })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './log-page.html',
})
export class LogPage {
  readonly id = input.required({ transform: numberAttribute });
  /** From the route's `data: { kind }`. */
  readonly kind = input<TitleKind>('movie');
  /** `?modus=nieuw` from "Opnieuw gezien" links. */
  readonly modus = input<string>();
  /** Series: `?s=N` rates one season, without it the whole series. */
  readonly s = input<number | undefined, unknown>(undefined, { transform: optionalNumber });
  /** Series: `?stop=1` is "Wil stoppen": a score so far and why, then your status is stopped. */
  readonly stop = input(false, { transform: (v: unknown) => !!v && v !== '0' });

  private readonly api = inject(Api);
  private readonly writes = inject(TitleWrites);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly group = inject(CurrentGroup);
  private readonly auth = inject(Auth);
  protected readonly lang = inject(Language).current;
  protected readonly tmdb = TMDB;
  protected readonly whereOptions = WHERE;

  protected readonly isShow = computed(() => this.kind() === 'show');
  protected readonly detail = resource({
    params: () =>
      this.isShow() ? undefined : { id: this.id(), group: this.group.slug() ?? undefined },
    loader: ({ params }) => this.api.invoke(getTitle, params),
  });
  protected readonly showDetail = resource({
    params: () =>
      this.isShow() ? { id: this.id(), group: this.group.slug() ?? undefined } : undefined,
    loader: ({ params }) => this.api.invoke(getShow, params),
  });
  /** Films, a series or one season, in one shape. */
  protected readonly data = computed<LogData | null>(() => {
    if (!this.isShow()) {
      const d = valueOr(this.detail, null);
      return d && filmLogData(d);
    }
    const d = valueOr(this.showDetail, null);
    return d && showLogData(d, this.s() ?? null, this.auth.me()?.id ?? null);
  });
  protected readonly meta = computed(() => this.data()?.title ?? null);
  protected readonly me = computed(() => this.data()?.me ?? null);
  protected readonly previous = computed(() => this.me()?.rating?.s ?? null);
  protected readonly others = computed(() =>
    (this.data()?.people ?? []).filter((p) => p.s !== null && p.s !== undefined),
  );
  protected readonly members = computed(() => (this.data()?.people ?? []).map((p) => p.user));
  protected readonly earlier = computed(() => this.me()?.earlier ?? []);
  protected readonly watchCount = computed(() => this.data()?.watches ?? 0);
  /** Series: the score from your seasons / episodes while you have no own one. */
  protected readonly calculated = computed(() => this.data()?.calculated ?? null);

  /** Rated before: edit (same viewing) or new (rewatch / changed your mind). */
  protected readonly mode = linkedSignal<'edit' | 'new'>(() => {
    if (this.modus() === 'nieuw') return 'new';
    return this.me()?.rating?.review ? 'new' : 'edit';
  });
  protected readonly rated = computed(() => this.previous() !== null);
  protected readonly step = signal<'score' | 'review'>('score');

  /**
   * A series has no `MyTitle` in its detail: the old-site hint comes from `/titles/{id}/me`,
   * for the series score only (not a season), while you have none.
   */
  private readonly myShowTitle = resource({
    params: () => (this.isShow() && !this.s() ? this.id() : undefined),
    loader: ({ params }) =>
      this.api.invoke(getMyTitle, { id: params }, apiContext({ quiet: true })),
  });
  /** "In 2014: ++" while unscored; the score input starts at its `startScore`. */
  protected readonly hint = computed(() => {
    if (this.previous() !== null) return null;
    const me = this.isShow() ? valueOr(this.myShowTitle, null) : valueOr(this.detail, null)?.me;
    return me?.hint ?? null;
  });

  protected readonly score = linkedSignal<number | null>(
    () => this.previous() ?? this.hint()?.startScore ?? null,
  );
  protected readonly unchanged = signal(false);
  protected readonly review = linkedSignal(() => this.me()?.rating?.review ?? '');
  protected readonly spoiler = linkedSignal(() => this.me()?.rating?.spoiler ?? false);
  /** Hidden from logged-out visitors of a public group. */
  protected readonly membersOnly = linkedSignal(() => this.me()?.rating?.visibility === 'members');

  protected readonly watchOpen = signal(false);
  protected readonly noWatch = signal(false);
  protected readonly when = signal<When>('now');
  protected readonly date = signal(todayIso());
  protected readonly where = signal<string | null>(null);
  protected readonly withOpen = signal(false);
  protected readonly withWho = signal<number[]>([]);
  protected readonly partial = signal(false);
  protected readonly saving = signal(false);

  /** A watch goes with this log: always, except fixing the same viewing or "alleen van mening veranderd". */
  protected readonly logsWatch = computed(
    () => !this.isShow() && !(this.rated() && this.mode() === 'edit') && !this.noWatch(),
  );

  protected watchLine(t: (key: string, params?: object) => string): string {
    const parts = [
      this.when() === 'now'
        ? t('when.now')
        : this.when() === 'undated'
          ? t('when.undated')
          : this.date(),
    ];
    const where = this.where();
    if (where) parts.push(t('where.' + where));
    const names = this.members()
      .filter((m) => this.withWho().includes(m.id))
      .map((m) => m.displayName.split(' ')[0]);
    parts.push(names.length ? t('withNames', { names: names.join(', ') }) : t('alone'));
    if (this.partial()) parts.push(t('partialShort'));
    return parts.join(' · ');
  }

  protected setScore(value: number | null): void {
    this.score.set(value);
    this.unchanged.set(false);
  }

  protected setMode(mode: 'edit' | 'new'): void {
    this.mode.set(mode);
    this.step.set('score');
  }

  protected keep(): void {
    this.score.set(this.previous());
    this.unchanged.set(true);
    this.step.set('review');
  }

  protected toggleWith(userId: number): void {
    this.withWho.update((list) =>
      list.includes(userId) ? list.filter((id) => id !== userId) : [...list, userId],
    );
  }

  protected async finish(): Promise<void> {
    this.saving.set(true);
    try {
      if (this.isShow()) {
        await this.api.invoke(logShow, { id: this.id(), body: this.showRequest() });
        this.leave();
        return;
      }
      const previous = valueOr(this.detail, null)?.me ?? null;
      const result = await this.writes.log(this.id(), this.request(), previous);
      if (result) {
        this.leave();
      }
    } finally {
      this.saving.set(false);
    }
  }

  /**
   * A series or season log: no watch (those come per episode). Nothing to say and not stopping:
   * keep the rating as it is.
   */
  showRequest(): ShowLogRequest {
    const reviewText = this.review().trim();
    const season = this.s() ?? null;
    const stop = this.stop();
    if (this.score() === null && !reviewText && !this.rated()) {
      return { mode: 'unchanged', season, stop };
    }
    return {
      mode: this.rated() ? this.mode() : 'new',
      rating: {
        s: this.score(),
        review: reviewText || null,
        spoiler: this.spoiler(),
        visibility: this.membersOnly() ? 'members' : 'public',
      },
      season,
      stop,
    };
  }

  protected leave(): void {
    if (this.router.lastSuccessfulNavigation()?.previousNavigation) {
      this.location.back();
    } else {
      void this.router.navigate([TITLE_PATH[this.kind()], this.id()]);
    }
  }

  /** The log as the API takes it. Visible so the unit tests can check the shapes. */
  request(): LogRequest {
    const reviewText = this.review().trim();
    const reviewSame = reviewText === (this.me()?.rating?.review ?? '').trim();
    const watch = this.logsWatch() ? this.watch() : null;
    let mode: LogMode = this.rated() ? this.mode() : 'new';
    if (watch && ((this.unchanged() && reviewSame) || (this.score() === null && !reviewText))) {
      // a rewatch with the same opinion, or a (partial) watch without a score
      return { mode: 'unchanged', watch };
    }
    if (this.unchanged() && this.rated()) {
      // same score, new words: still a new version on a rewatch
      mode = this.mode();
    }
    return {
      mode,
      rating: {
        s: this.score(),
        review: reviewText || null,
        spoiler: this.spoiler(),
        visibility: this.membersOnly() ? 'members' : 'public',
      },
      watch,
    };
  }

  private watch(): WatchRequest {
    const when = this.when();
    return {
      at:
        when === 'undated'
          ? null
          : when === 'now'
            ? new Date().toISOString()
            : new Date(`${this.date()}T12:00:00`).toISOString(),
      precision: when === 'undated' ? 'none' : when === 'now' ? 'exact' : 'day',
      partial: this.partial(),
      whereKind: this.where(),
      with: this.withWho(),
    };
  }
}

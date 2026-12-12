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
import { getTitle } from '../../core/api/fn/titles/get-title';
import type { LogMode, LogRequest, WatchRequest } from '../../core/api/models';
import { CurrentGroup } from '../../core/auth/current-group';
import { Language } from '../../core/i18n/i18n';
import { valueOr } from '../../core/resource';
import { formatScore, round1, scoreColor } from '../../shared/calc/scores';
import { Avatar } from '../../shared/ui/avatar';
import { ScoreBadge } from '../../shared/ui/score-badge';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { TitleWrites } from '../data/title-writes';
import { TMDB } from '../list/cells';

export type When = 'now' | 'date' | 'undated';
/** Stored as `whereKind`; labels live in i18n. */
export const WHERE = ['cinema', 'netflix', 'prime', 'tv', 'download', 'other'] as const;

const MIN = 1;
const MAX = 10;
const START = 7;

/** "2026-12-12" in Amsterdam, for the date input and "Vandaag". */
function todayIso(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
}

/**
 * Log a film: score (with the watch line on top), then an optional review. On a film you rated
 * before: "Aanpassen" (same viewing, overwrite) or "Opnieuw gezien" (new version, the old one goes
 * to Eerder beoordeeld), and "Ongewijzigd" keeps your score for a rewatch.
 */
@Component({
  selector: 'app-log-page',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports, Avatar, ScoreBadge, ShortDatePipe],
  providers: [provideIcons({ lucideEye, lucideUsers })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './log-page.html',
})
export class LogPage {
  readonly id = input.required({ transform: numberAttribute });
  /** `?modus=nieuw` from "Opnieuw gezien" links. */
  readonly modus = input<string>();

  private readonly api = inject(Api);
  private readonly writes = inject(TitleWrites);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly group = inject(CurrentGroup);
  protected readonly lang = inject(Language).current;
  protected readonly tmdb = TMDB;
  protected readonly whereOptions = WHERE;

  protected readonly detail = resource({
    params: () => ({ id: this.id(), group: this.group.slug() ?? undefined }),
    loader: ({ params }) => this.api.invoke(getTitle, params),
  });
  protected readonly data = computed(() => valueOr(this.detail, null));
  protected readonly meta = computed(() => this.data()?.title ?? null);
  protected readonly me = computed(() => this.data()?.me ?? null);
  protected readonly previous = computed(() => this.me()?.rating?.s ?? null);
  protected readonly others = computed(() =>
    (this.data()?.people ?? []).filter((p) => p.s !== null && p.s !== undefined),
  );
  protected readonly members = computed(() => (this.data()?.people ?? []).map((p) => p.user));
  protected readonly earlier = computed(() => this.me()?.earlier ?? []);
  protected readonly watchCount = computed(() => this.me()?.watches.length ?? 0);

  /** Rated before: edit (same viewing) or new (rewatch / changed your mind). */
  protected readonly mode = linkedSignal<'edit' | 'new'>(() => {
    if (this.modus() === 'nieuw') return 'new';
    return this.me()?.rating?.review ? 'new' : 'edit';
  });
  protected readonly rated = computed(() => this.previous() !== null);
  protected readonly step = signal<'score' | 'review'>('score');

  protected readonly score = linkedSignal<number | null>(() => this.previous());
  protected readonly unchanged = signal(false);
  protected readonly review = linkedSignal(() => this.me()?.rating?.review ?? '');
  protected readonly spoiler = linkedSignal(() => this.me()?.rating?.spoiler ?? false);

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
    () => !(this.rated() && this.mode() === 'edit') && !this.noWatch(),
  );
  protected readonly color = computed(() => scoreColor(this.score() ?? START));
  protected readonly scoreText = computed(() => formatScore(this.score()));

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

  protected nudge(by: number): void {
    const next = round1((this.score() ?? START) + by);
    this.score.set(Math.min(MAX, Math.max(MIN, next)));
    this.unchanged.set(false);
  }

  protected slide(value: string): void {
    this.score.set(round1(Number(value)));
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
    const body = this.request();
    this.saving.set(true);
    const result = await this.writes.log(this.id(), body, this.me());
    this.saving.set(false);
    if (result) {
      this.leave();
    }
  }

  protected leave(): void {
    if (this.router.lastSuccessfulNavigation()?.previousNavigation) {
      this.location.back();
    } else {
      void this.router.navigate(['/film', this.id()]);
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
        visibility: this.me()?.rating?.visibility ?? 'public',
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

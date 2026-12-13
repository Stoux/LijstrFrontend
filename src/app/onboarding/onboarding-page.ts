import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePin } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { myStats } from '../core/api/fn/stats/my-stats';
import { Auth } from '../core/auth/auth';
import { CurrentGroup } from '../core/auth/current-group';
import { apiContext } from '../core/http/api-context';
import { valueOr } from '../core/resource';
import { FilmStore } from '../films/data/film-store';
import { A_NONE, F_REVIEW } from '../shared/data/member-ops';
import { Avatar } from '../shared/ui/avatar';
import { Wordmark } from '../shared/ui/wordmark';
import { OnboardingState } from './onboarding-state';
import { RateStep } from './rate-step';
import { SeriesStep } from './series-step';

type Step = 'welcome' | 'reviewers' | 'rate' | 'series' | 'done';

const FLOWS: Record<'new' | 'existing', Step[]> = {
  new: ['reviewers', 'rate', 'series', 'done'],
  existing: ['welcome', 'series', 'done'],
};
const NEWS = ['series', 'seen', 'feed', 'yir'];
const NEWS_ICON: Record<string, string> = { series: '📺', seen: '✓', feed: '💬', yir: '🎁' };

/**
 * `/welkom` (OPEN-QUESTIONS §29): a new invitee gets Reviewers → Raten → Series → Klaar, someone
 * from the old Lijstr gets Welkom → Series → Klaar. Every step can be skipped; finishing or
 * skipping marks it done, the dashboard nudges until then. `?wie=nieuw` comes from the invite.
 */
@Component({
  selector: 'app-onboarding-page',
  imports: [
    TranslocoDirective,
    RouterLink,
    NgIcon,
    HlmButtonImports,
    Avatar,
    Wordmark,
    RateStep,
    SeriesStep,
  ],
  providers: [provideIcons({ lucidePin })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main
      *transloco="let t; prefix: 'onboarding'"
      class="mx-auto min-h-dvh max-w-4xl px-4 py-8"
      data-testid="onboarding"
    >
      <div class="flex items-center justify-between">
        <span class="text-2xl"><app-wordmark /></span>
        @if (step() !== 'done') {
          <button type="button" class="text-muted-foreground text-sm" (click)="skip()">
            {{ t('skip') }}
          </button>
        }
      </div>
      <ol class="mt-6 flex gap-2">
        @for (s of steps(); track s; let i = $index) {
          <li class="flex-1" [attr.aria-current]="i === index() ? 'step' : null">
            <div
              class="h-1 rounded-full"
              [class]="index() >= i ? 'bg-primary' : 'bg-surface-2'"
            ></div>
            <div
              class="mt-1 hidden text-[11px] sm:block"
              [class]="index() === i ? 'font-semibold' : 'text-muted-foreground'"
            >
              {{ t('steps.' + s) }}
            </div>
          </li>
        }
      </ol>

      @switch (step()) {
        @case ('welcome') {
          <section class="mt-8 max-w-2xl" data-testid="onb-welcome">
            <div class="label">{{ t('welcome.label', { name: firstName() }) }}</div>
            <h1 class="h-display mt-1 text-4xl lg:text-5xl">{{ t('welcome.title') }}</h1>
            <div class="card mt-5 flex flex-wrap gap-6 p-4">
              <div>
                <div class="h-display num text-3xl" data-testid="onb-scored">{{ scoredAll() }}</div>
                <div class="text-muted-foreground text-xs">{{ t('welcome.scored') }}</div>
              </div>
              <div>
                <div class="h-display num text-3xl">{{ mine().reviews }}</div>
                <div class="text-muted-foreground text-xs">{{ t('welcome.reviews') }}</div>
              </div>
              @if (years(); as y) {
                <div>
                  <div class="h-display num text-3xl" data-testid="onb-years">{{ y }}</div>
                  <div class="text-muted-foreground text-xs">{{ t('welcome.years') }}</div>
                </div>
              }
              <div class="text-muted-foreground -mt-3 basis-full text-sm">
                {{ t('welcome.kept') }}
              </div>
            </div>
            <div class="mt-6 grid gap-3 sm:grid-cols-2">
              @for (n of news; track n) {
                <div class="card p-4">
                  <div class="text-2xl" aria-hidden="true">{{ newsIcon[n] }}</div>
                  <div class="mt-2 font-semibold">{{ t('welcome.news.' + n + '.t') }}</div>
                  <div class="text-muted-foreground mt-1 text-sm">
                    {{ t('welcome.news.' + n + '.s') }}
                  </div>
                </div>
              }
            </div>
          </section>
        }
        @case ('reviewers') {
          <section class="mt-8 max-w-2xl" data-testid="onb-reviewers">
            <h1 class="h-display text-4xl">{{ t('reviewers.title') }}</h1>
            <p class="text-muted-foreground mt-2">{{ t('reviewers.text') }}</p>
            <div class="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
              @for (m of others(); track m.id) {
                <button
                  type="button"
                  class="card flex w-full items-center gap-3 p-3 text-left"
                  [attr.aria-pressed]="pins().includes(m.id)"
                  (click)="togglePin(m.id)"
                >
                  <app-avatar [initials]="m.initials" [seed]="m.id" [color]="m.color" [size]="40" />
                  <div class="min-w-0 flex-1">
                    <div class="truncate font-semibold">{{ m.displayName }}</div>
                    <div class="text-muted-foreground truncate text-xs">
                      {{ t('reviewers.scores', { n: m.scores }) }}
                    </div>
                  </div>
                  <span class="chip shrink-0" [class.chip-on]="pins().includes(m.id)">
                    @if (pins().includes(m.id)) {
                      <ng-icon name="lucidePin" size="12" />
                      {{ t('reviewers.pinned') }}
                    } @else {
                      {{ t('reviewers.follow') }}
                    }
                  </span>
                </button>
              }
            </div>
            <p class="text-muted-foreground mt-3 text-xs">{{ t('reviewers.hint') }}</p>
          </section>
        }
        @case ('rate') {
          <app-rate-step class="mt-8" (scoredChange)="scored.set($event)" />
        }
        @case ('series') {
          <app-series-step class="mt-8" (countChange)="shows.set($event)" />
        }
        @case ('done') {
          <section class="mt-12 text-center" data-testid="onb-done">
            <div class="text-6xl" aria-hidden="true">🎬</div>
            <h1 class="h-display mt-3 text-4xl">{{ t('done.title') }}</h1>
            <p class="text-muted-foreground mx-auto mt-2 max-w-md">
              {{ flow() === 'existing' ? t('done.textExisting') : t('done.textNew') }}
            </p>
            <div class="mx-auto mt-6 grid max-w-sm grid-cols-3 gap-3 text-sm">
              <div class="card p-3">
                <div class="h-display num text-3xl">{{ mine().scored }}</div>
                {{ t('done.scores') }}
              </div>
              <div class="card p-3">
                <div class="h-display num text-3xl">{{ shows() }}</div>
                {{ t('done.series') }}
              </div>
              <div class="card p-3">
                <div class="h-display num text-bad text-3xl">{{ mine().outstanding }}</div>
                {{ t('done.outstanding') }}
              </div>
            </div>
            <a hlmBtn size="lg" class="mt-8 px-10" routerLink="/" data-testid="onb-home">{{
              t('done.toHome')
            }}</a>
          </section>
        }
      }

      @if (step() !== 'done') {
        <div class="mt-8 flex gap-2">
          @if (index() > 0) {
            <button hlmBtn variant="secondary" type="button" (click)="go(index() - 1)">
              {{ t('back') }}
            </button>
          }
          <button hlmBtn size="lg" class="flex-1" type="button" (click)="advance()">
            {{
              step() === 'rate'
                ? t('doneRating')
                : step() === 'series' && !shows()
                  ? t('later')
                  : t('next')
            }}
          </button>
        </div>
      }
    </main>
  `,
})
export class OnboardingPage {
  /** `nieuw` from the invite; otherwise decided by whether you have films answered. */
  readonly wie = input<string>();

  private readonly auth = inject(Auth);
  private readonly state = inject(OnboardingState);
  /**
   * The status as the page opened: finishing or skipping flips it to `done`, and the flow must
   * not change under you then (its steps, so the step you're on).
   */
  private readonly opened = this.state.status();
  private readonly api = inject(Api);
  protected readonly store = inject(FilmStore);
  private readonly group = inject(CurrentGroup);

  protected readonly news = NEWS;
  protected readonly newsIcon = NEWS_ICON;
  protected readonly index = signal(0);
  protected readonly scored = signal(0);
  protected readonly shows = signal(0);

  /** Your counts as the group list has them (scored, reviews, outstanding). */
  protected readonly mine = computed(() => {
    const slot = this.store.viewerSlot();
    let scored = 0;
    let reviews = 0;
    let outstanding = 0;
    if (slot >= 0) {
      for (const r of this.store.records()) {
        if (r.s[slot]) scored++;
        if (r.f[slot] & F_REVIEW) reviews++;
        if (r.groupN > 0 && r.a[slot] === A_NONE && !r.s[slot]) outstanding++;
      }
    }
    return { scored, reviews, outstanding };
  });

  /** The account says which flow (backend `Me.onboarding`); else the invite link, else a guess. */
  protected readonly flow = computed<'new' | 'existing'>(() => {
    const status = this.opened;
    if (status === 'new' || status === 'existing') return status;
    if (this.wie() === 'nieuw') return 'new';
    return this.mine().scored > 0 ? 'existing' : 'new';
  });

  /** All-time stats for the Welkom counts; the group list's numbers until they're in. */
  private readonly stats = resource({
    params: () => (this.flow() === 'existing' ? true : undefined),
    loader: () => this.api.invoke(myStats, { period: 'all' }, apiContext({ quiet: true })),
  });
  protected readonly scoredAll = computed(
    () => valueOr(this.stats, null)?.stats.kpis.filmsScored ?? this.mine().scored,
  );
  protected readonly years = this.state.years;
  protected readonly steps = computed(() => FLOWS[this.flow()]);
  protected readonly step = computed(
    () => this.steps()[Math.min(this.index(), this.steps().length - 1)],
  );

  protected readonly firstName = computed(() => this.auth.me()?.displayName.split(' ')[0] ?? '');

  /** Group members but you, with how many scores they have. */
  protected readonly others = computed(() => {
    const me = this.auth.me()?.id;
    return this.store
      .members()
      .filter((m) => m.id !== me)
      .map((m) => {
        const slot = this.store.slot(m.id);
        let scores = 0;
        if (slot >= 0) for (const r of this.store.records()) if (r.s[slot]) scores++;
        return { ...m, scores };
      });
  });
  /** Your pins as you tap them; saved when you move on. */
  protected readonly pins = linkedSignal(() => this.store.pins());
  private pinsTouched = false;

  constructor() {
    effect(() => {
      const slug = this.group.slug();
      if (slug) untracked(() => void this.store.open(slug).catch(() => undefined));
    });
  }

  protected togglePin(userId: number): void {
    this.pinsTouched = true;
    this.pins.update((p) => (p.includes(userId) ? p.filter((x) => x !== userId) : [...p, userId]));
  }

  protected go(i: number): void {
    this.index.set(Math.max(0, i));
  }

  protected advance(): void {
    if (this.step() === 'reviewers' && this.pinsTouched) {
      this.pinsTouched = false;
      void this.store.setPins(this.pins()).catch(() => undefined);
    }
    this.go(this.index() + 1);
    if (this.step() === 'done') this.state.finish();
  }

  protected skip(): void {
    this.state.finish();
    this.index.set(this.steps().length - 1);
  }
}

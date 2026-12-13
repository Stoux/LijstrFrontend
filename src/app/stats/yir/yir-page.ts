import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideDownload, lucideRepeat, lucideShare2, lucideX } from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoService, translateObjectSignal } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { getDashboardFilms } from '../../core/api/fn/films/get-dashboard-films';
import { myYir } from '../../core/api/fn/stats/my-yir';
import { myYirYears } from '../../core/api/fn/stats/my-yir-years';
import { CurrentGroup } from '../../core/auth/current-group';
import { Language } from '../../core/i18n/i18n';
import { Notifier } from '../../core/notify/notifier';
import { Preload, preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { yirCall } from './yir.preload';
import { TMDB } from '../../shared/ui/tmdb';
import { formatCount, hoursOf } from '../data/stats-calc';
import { StoryCardView } from './story-card';
import { type StoryCard, storyCards } from './yir-cards';
import { cardImage, shareOrDownload } from './yir-share';

type ShareFormat = 'story' | 'square';

/** Real pixels of the shared image per format. */
const SHARE_WIDTH: Record<ShareFormat, number> = { story: 1080, square: 1080 };
/** A swipe needs this many pixels sideways. */
const SWIPE = 40;

/**
 * Year in Review: stories you tap or swipe through (← → on desktop), full screen on mobile,
 * framed with the card list beside it on desktop. Locked with a "so far" teaser before
 * 1 December; any card shares as an image made right here in the browser.
 */
@Component({
  selector: 'app-yir-page',
  imports: [NgIcon, TranslocoDirective, RouterLink, HlmButtonImports, StoryCardView],
  providers: [provideIcons({ lucideDownload, lucideRepeat, lucideShare2, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', '(document:keydown)': 'key($event)' },
  template: `
    <div *transloco="let t; prefix: 'stats.yir'" class="px-4 py-6 lg:px-8">
      @if (yir.error() || years.error()) {
        <p class="text-muted-foreground text-sm">{{ t('failed') }}</p>
      } @else if (noYears()) {
        <div class="mx-auto max-w-md py-10 text-center" data-testid="yir-none">
          <h1 class="h-display text-3xl">{{ t('none.title') }}</h1>
          <p class="text-muted-foreground mt-2">{{ t('none.text') }}</p>
        </div>
      } @else if (data(); as y) {
        @if (y.state === 'locked') {
          <!-- before 1 December -->
          <div class="mx-auto max-w-md py-10 text-center" data-testid="yir-locked">
            <div class="text-6xl" aria-hidden="true">🎁</div>
            <h1 class="h-display mt-4 text-3xl">{{ t('locked.title', { year: y.year }) }}</h1>
            <p class="text-muted-foreground mt-2">{{ t('locked.text') }}</p>
            @if (y.soFar; as f) {
              <div class="card mt-6 space-y-2 p-4 text-left text-sm">
                <div class="label">{{ t('locked.soFar') }}</div>
                <div class="flex justify-between">
                  <span>{{ t('locked.films') }}</span><b class="num">{{ count(f.films) }}</b>
                </div>
                <div class="flex justify-between">
                  <span>{{ t('locked.episodes') }}</span><b class="num">{{ count(f.episodes) }}</b>
                </div>
                <div class="flex justify-between">
                  <span>{{ t('locked.hours') }}</span>
                  <b class="num">{{ count(hours(f.minutes)) }}</b>
                </div>
              </div>
            }
            @if (hasPast()) {
              <a hlmBtn variant="secondary" class="mt-6" routerLink="/jaar/alle">{{
                t('earlier')
              }}</a>
            }
          </div>
        } @else {
          <div class="lg:flex lg:items-start lg:justify-center lg:gap-10">
            <!-- the story: full screen on mobile, framed on desktop -->
            <div
              class="fixed inset-0 z-50 bg-black lg:static lg:z-auto lg:shrink-0 lg:bg-transparent"
            >
              <div
                class="relative h-full w-full touch-pan-y overflow-hidden text-white select-none lg:aspect-[9/16] lg:h-auto lg:w-[min(420px,calc((100vh-6rem)*9/16))] lg:rounded-[28px] lg:shadow-2xl"
                [style.background]="current().bg"
                (pointerdown)="down($event)"
                (pointerup)="up($event)"
                data-testid="yir-story"
              >
                <h1 class="sr-only">{{ t('yours', { year: y.year }) }}</h1>
                @if (current().img; as img) {
                  <img
                    class="absolute inset-0 size-full object-cover opacity-35"
                    [src]="tmdb + 'w780' + img"
                    alt=""
                  />
                }
                <div
                  class="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/85"
                ></div>

                <!-- progress + header -->
                <div class="absolute inset-x-3 top-3 z-10 flex gap-1">
                  @for (c of cards(); track c.key; let j = $index) {
                    <div class="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                      <div class="h-full bg-white" [style.width.%]="j <= index() ? 100 : 0"></div>
                    </div>
                  }
                </div>
                <div class="absolute inset-x-4 top-7 z-10 flex items-center gap-2 text-xs">
                  <span class="font-display tracking-wide">LIJSTR · {{ y.year }}</span>
                  <span class="text-white/60">
                    @if (current().part === 'group') {
                      · {{ groupName() }}
                    } @else if (current().part === 'me') {
                      · {{ t('me') }}
                    }
                  </span>
                  <a
                    class="-m-1 ml-auto p-1 lg:hidden"
                    routerLink="/stats"
                    [attr.aria-label]="t('close')"
                  >
                    <ng-icon name="lucideX" size="20" />
                  </a>
                </div>

                <!-- body -->
                <div class="absolute inset-0 flex flex-col justify-end p-6 pb-20">
                  <app-story-card [card]="current()" />
                  @if (index() === 0 && behind(); as b) {
                    <a
                      class="relative z-20 mt-4 inline-block self-start rounded-full bg-white/15 px-3 py-1.5 text-xs"
                      routerLink="/openstaand"
                      [queryParams]="{ focus: 1 }"
                      data-testid="yir-behind"
                      >{{ t('behind', { pct: b.pct }) }}</a
                    >
                  }
                </div>

                <!-- tap zones -->
                <button
                  type="button"
                  class="absolute top-12 bottom-16 left-0 w-1/3"
                  [attr.aria-label]="t('prev')"
                  (click)="tap(-1)"
                ></button>
                <button
                  type="button"
                  class="absolute top-12 right-0 bottom-16 w-2/3"
                  [attr.aria-label]="t('next')"
                  (click)="tap(1)"
                ></button>

                <!-- footer -->
                <div
                  class="absolute inset-x-0 bottom-0 z-10 flex items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
                >
                  @if (current().part === 'end') {
                    <button
                      hlmBtn
                      size="sm"
                      variant="secondary"
                      class="flex-1"
                      type="button"
                      (click)="index.set(0)"
                    >
                      <ng-icon name="lucideRepeat" size="12" /> {{ t('again') }}
                    </button>
                    <a hlmBtn size="sm" variant="secondary" class="flex-1" routerLink="/stats">{{
                      t('toStats')
                    }}</a>
                    @if (hasPast()) {
                      <a
                        hlmBtn
                        size="sm"
                        variant="secondary"
                        class="flex-1"
                        routerLink="/jaar/alle"
                        >{{ t('otherYears') }}</a
                      >
                    }
                  } @else {
                    <span class="text-xs text-white/60" data-testid="yir-position"
                      >{{ index() + 1 }} / {{ cards().length }}</span
                    >
                    <button
                      hlmBtn
                      size="sm"
                      class="ml-auto border-white! bg-white! text-black!"
                      type="button"
                      (click)="shareOpen.set(true)"
                    >
                      <ng-icon name="lucideShare2" size="12" /> {{ t('share') }}
                    </button>
                  }
                </div>
              </div>
            </div>

            <!-- desktop: every card -->
            <aside class="sticky top-6 hidden w-72 lg:block">
              <div class="label">Year in Review</div>
              <div class="h-display text-4xl" aria-hidden="true">
                {{ t('yours', { year: y.year }) }}
              </div>
              @if (y.oldLijstr) {
                <p class="text-muted-foreground mt-1 text-xs">{{ t('oldLijstr') }}</p>
              }
              <div class="mt-5 space-y-0.5">
                @for (c of cards(); track c.key; let j = $index) {
                  @if (c.part === 'group' && (j === 0 || cards()[j - 1].part !== 'group')) {
                    <div class="label mt-4 mb-1">{{ groupName() }}</div>
                  }
                  <button
                    type="button"
                    class="flex w-full items-center gap-2 rounded-ui px-3 py-2 text-left text-sm"
                    [class]="
                      j === index()
                        ? 'bg-surface-2 font-semibold'
                        : 'text-muted-foreground hover:bg-surface-2'
                    "
                    (click)="index.set(j)"
                  >
                    <span class="size-2 shrink-0 rounded-full" [style.background]="c.bg"></span>
                    <span class="truncate">{{ c.kicker }}</span>
                  </button>
                }
              </div>
              <div class="text-muted-foreground mt-5 text-xs">{{ t('keys') }}</div>
              @if (hasPast()) {
                <a
                  hlmBtn
                  size="sm"
                  variant="secondary"
                  class="mt-4 w-full"
                  routerLink="/jaar/alle"
                  >{{ t('earlier') }}</a
                >
              }
            </aside>
          </div>

          <!-- share sheet -->
          @if (shareOpen()) {
            <div
              class="fixed inset-0 z-[60] bg-black/60"
              (click)="shareOpen.set(false)"
              aria-hidden="true"
            ></div>
            <div
              class="bg-surface fixed inset-x-0 bottom-0 z-[60] rounded-t-card border p-5 pb-8 lg:inset-x-auto lg:top-1/2 lg:bottom-auto lg:left-1/2 lg:w-[440px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-card"
              role="dialog"
              aria-modal="true"
              [attr.aria-label]="t('shareTitle')"
              data-testid="yir-share"
            >
              <div class="mb-3 flex items-center">
                <b>{{ t('shareTitle') }}</b>
                <button
                  type="button"
                  class="text-muted-foreground ml-auto"
                  [attr.aria-label]="t('close')"
                  (click)="shareOpen.set(false)"
                >
                  <ng-icon name="lucideX" size="18" />
                </button>
              </div>
              <div class="mb-3 flex gap-2">
                <button
                  type="button"
                  class="chip py-1!"
                  [class.chip-on]="format() === 'story'"
                  (click)="format.set('story')"
                >
                  {{ t('formatStory') }}
                </button>
                <button
                  type="button"
                  class="chip py-1!"
                  [class.chip-on]="format() === 'square'"
                  (click)="format.set('square')"
                >
                  {{ t('formatSquare') }}
                </button>
              </div>
              <div class="flex justify-center">
                <div
                  #shareNode
                  class="relative flex flex-col justify-between overflow-hidden rounded-xl p-4 text-white"
                  [class]="
                    format() === 'story' ? 'aspect-[9/16] w-[180px]' : 'aspect-square w-[240px]'
                  "
                  [style.background]="current().bg"
                  data-testid="yir-share-preview"
                >
                  @if (current().img; as img) {
                    <img
                      class="absolute inset-0 size-full object-cover opacity-35"
                      [src]="tmdb + 'w500' + img"
                      alt=""
                      crossorigin="anonymous"
                    />
                  }
                  <div class="absolute inset-0 bg-gradient-to-b from-black/30 to-black/80"></div>
                  <div class="relative flex justify-between text-[9px] text-white/80">
                    <span class="font-display">LIJSTR · {{ y.year }}</span>
                  </div>
                  <div class="relative">
                    <app-story-card
                      [card]="current()"
                      [small]="true"
                      [anon]="current().anon !== undefined && !names()"
                    />
                    <div class="mt-3 text-[8px] text-white/50">lijstr.nl</div>
                  </div>
                </div>
              </div>
              @if (current().anon) {
                <label class="mt-4 flex items-center gap-2 text-sm">
                  <input type="checkbox" [checked]="names()" (change)="names.set(!names())" />
                  {{ t('names') }}
                </label>
                @if (!names()) {
                  <p class="text-muted-foreground mt-1 text-xs">{{ t('namesOff') }}</p>
                }
              }
              <div class="mt-4 flex gap-2">
                <button
                  hlmBtn
                  class="flex-1"
                  type="button"
                  [disabled]="busy()"
                  (click)="send('share')"
                >
                  <ng-icon name="lucideShare2" size="14" /> {{ t('share') }}
                </button>
                <button
                  hlmBtn
                  variant="secondary"
                  type="button"
                  [disabled]="busy()"
                  (click)="send('download')"
                >
                  <ng-icon name="lucideDownload" size="14" /> {{ t('save') }}
                </button>
              </div>
            </div>
          }
        }
      } @else {
        <div class="mx-auto aspect-[9/16] max-w-sm skeleton rounded-[28px]" aria-busy="true"></div>
      }
    </div>
  `,
})
export class YirPage {
  /** `/jaar/:year`; empty = the newest year. */
  readonly year = input<string>();

  private readonly api = inject(Api);
  private readonly group = inject(CurrentGroup);
  private readonly transloco = inject(TranslocoService);
  private readonly notifier = inject(Notifier);
  private readonly lang = inject(Language).current;
  private readonly shareNode = viewChild<ElementRef<HTMLElement>>('shareNode');
  /** Read so the cards rebuild once the texts are in (and on a language switch). */
  private readonly texts = translateObjectSignal('yir.card');

  protected readonly tmdb = TMDB;
  protected readonly groupName = computed(() => this.group.group()?.name ?? '');

  private readonly preload = inject(Preload);
  protected readonly years = resource({ loader: () => this.preload.take(myYirYears, {}) });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly firstYears = preloadedFor(() => [myYirYears, {}] as const);
  private readonly yearList = computed(() => valueOr(this.years, null) ?? this.firstYears() ?? []);
  protected readonly noYears = computed(
    () => (this.years.hasValue() || !!this.firstYears()) && !this.yearList().length,
  );
  protected readonly hasPast = computed(() => this.yearList().length > 1);
  private readonly target = computed(() => {
    const asked = Number(this.year());
    return asked > 0 ? asked : (this.yearList()[0]?.year ?? null);
  });

  private readonly yirParams = computed(() => {
    const year = this.target();
    return year ? yirCall(year, this.group.slug()) : null;
  });
  protected readonly yir = resource({
    params: () => this.yirParams()?.[1],
    loader: ({ params }) => this.preload.take(myYir, params),
  });
  private readonly firstYir = preloadedFor(() => this.yirParams());
  protected readonly data = computed(() => valueOr(this.yir, null) ?? this.firstYir() ?? null);

  private readonly dashboard = resource({
    params: () => (this.data()?.state === 'live' ? true : undefined),
    loader: () => this.api.invoke(getDashboardFilms, {}),
  });
  /** Under 80 % filled in: the first card says the numbers aren't final. */
  protected readonly behind = computed(() => {
    const slug = this.group.slug();
    const filled = valueOr(this.dashboard, []).find((g) => g.group.slug === slug)?.filled;
    return filled?.low ? filled : null;
  });

  protected readonly cards = computed<StoryCard[]>(() => {
    const y = this.data();
    this.texts();
    if (!y) return [];
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate('stats.yir.' + key, params);
    return storyCards(y, t, this.lang(), this.groupName());
  });
  /** Back to the first card for every new year. */
  protected readonly index = linkedSignal({ source: this.cards, computation: () => 0 });
  protected readonly current = computed(
    () => this.cards()[Math.min(this.index(), this.cards().length - 1)],
  );

  protected readonly shareOpen = signal(false);
  protected readonly format = signal<ShareFormat>('story');
  /** "Namen van groepsgenoten tonen", on by default. */
  protected readonly names = signal(true);
  protected readonly busy = signal(false);
  private startX: number | null = null;
  /** Set by a swipe so the click that follows doesn't move again. */
  private swiped = false;

  protected next(): void {
    this.index.update((i) => Math.min(this.cards().length - 1, i + 1));
  }

  protected prev(): void {
    this.index.update((i) => Math.max(0, i - 1));
  }

  protected key(event: KeyboardEvent): void {
    if (this.shareOpen()) {
      if (event.key === 'Escape') this.shareOpen.set(false);
      return;
    }
    if (event.key === 'ArrowRight') this.next();
    if (event.key === 'ArrowLeft') this.prev();
  }

  protected down(event: PointerEvent): void {
    this.startX = event.clientX;
    this.swiped = false;
  }

  protected up(event: PointerEvent): void {
    if (this.startX === null) return;
    const dx = event.clientX - this.startX;
    this.startX = null;
    if (Math.abs(dx) < SWIPE) return;
    // a swipe isn't also a tap on the zone under the finger
    this.swiped = true;
    if (dx < 0) this.next();
    else this.prev();
  }

  protected tap(by: 1 | -1): void {
    if (this.swiped) {
      this.swiped = false;
      return;
    }
    if (by > 0) this.next();
    else this.prev();
  }

  protected count(n: number): string {
    return formatCount(n, this.lang());
  }

  protected hours(minutes: number): number {
    return hoursOf(minutes);
  }

  protected async send(prefer: 'share' | 'download'): Promise<void> {
    const node = this.shareNode()?.nativeElement;
    const y = this.data();
    if (!node || !y) return;
    this.busy.set(true);
    try {
      const blob = await cardImage(node, SHARE_WIDTH[this.format()]);
      await shareOrDownload(blob, `lijstr-${y.year}-${this.current().key}.png`, prefer);
      this.shareOpen.set(false);
    } catch {
      this.notifier.error(this.transloco.translate('stats.yir.shareFailed'));
    } finally {
      this.busy.set(false);
    }
  }
}

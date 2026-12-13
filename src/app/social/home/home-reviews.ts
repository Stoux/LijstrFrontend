import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { CurrentGroup } from '../../core/auth/current-group';
import { Language } from '../../core/i18n/i18n';
import { preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { MdText } from '../../shared/thread/md-text';
import { Avatar } from '../../shared/ui/avatar';
import { RelativeTimePipe } from '../../shared/ui/relative-time.pipe';
import { ScoreBadge } from '../../shared/ui/score-badge';
import { TMDB } from '../../shared/ui/tmdb';
import { SocialApi } from '../data/social-api';
import type { FeedItem, FeedType } from '../data/social-models';
import { titleLink } from '../feed/feed-item';
import { socialScope } from '../social-scope';

/** The widget's feed query; the home route starts the unpinned one (core/preload.ts). */
export function homeReviewsQuery(group: string, pinned = false) {
  return { group, pinned, types: ['ratings', 'reviews'] as FeedType[] };
}

const WITH_TEXT = 4;
const BARE = 8;

/** Bundled ratings ("3 mensen gaven een cijfer") count as their single ratings here. */
export function scored(items: readonly FeedItem[]): FeedItem[] {
  return items
    .flatMap((i) => (i.bundle?.children.length ? i.bundle.children : [i]))
    .filter((i) => i.title && (i.rating?.s ?? null) !== null);
}

/**
 * Home's "Recente reviews" (prototype dashboard): the latest scores with a text up front, the text
 * leading and the number supporting; scores without a word as a compact list below. Texts past
 * your progress stay closed until you open them.
 */
@Component({
  selector: 'app-home-reviews',
  imports: [
    RouterLink,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    MdText,
    Avatar,
    RelativeTimePipe,
    ScoreBadge,
  ],
  providers: [socialScope, provideIcons({ lucideChevronRight })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section *transloco="let t; prefix: 'social.feed.home'" data-testid="home-reviews">
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <h2 class="h-display mr-auto text-2xl">{{ t('reviews') }}</h2>
        <div class="flex gap-1" role="group" [attr.aria-label]="t('who')">
          <button
            type="button"
            class="chip"
            [class.chip-on]="!pinned()"
            [attr.aria-pressed]="!pinned()"
            (click)="pinned.set(false)"
          >
            {{ t('everyone') }}
          </button>
          <button
            type="button"
            class="chip"
            [class.chip-on]="pinned()"
            [attr.aria-pressed]="pinned()"
            data-testid="reviews-pinned"
            (click)="pinned.set(true)"
          >
            {{ t('pinned') }}
          </button>
        </div>
        <a routerLink="/feed" [queryParams]="{ types: 'ratings,reviews' }" class="label ml-2">{{
          t('all')
        }}</a>
      </div>
      @if (page.isLoading() && !preloaded() && !items().length) {
        <div class="skeleton h-40" aria-busy="true"></div>
      } @else if (!items().length) {
        <div class="card p-4" data-testid="home-reviews-empty">
          @if (pinned()) {
            <b>{{ t('nonePinned') }}</b>
            <p class="text-muted-foreground text-sm">
              {{ t('nonePinnedText') }}
              <a class="link" routerLink="/instellingen/reviewers">{{ t('pickReviewers') }}</a>
            </p>
          } @else {
            <b>{{ t('none') }}</b>
            <p class="text-muted-foreground text-sm">{{ t('noneText') }}</p>
          }
        </div>
      } @else {
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          @for (f of withText(); track f.id) {
            <article
              class="bg-secondary flex min-w-0 gap-3 rounded-ui p-3"
              data-testid="home-review"
            >
              <a class="shrink-0 self-start" [routerLink]="link(f)">
                @if (f.title?.poster; as p) {
                  <img
                    class="aspect-[2/3] w-14 rounded object-cover"
                    [src]="tmdb + 'w154' + p"
                    alt=""
                  />
                } @else {
                  <span class="bg-background block aspect-[2/3] w-14 rounded"></span>
                }
              </a>
              <div class="flex min-w-0 flex-1 flex-col">
                @if (f.gated && !opened().has(f.id)) {
                  <button
                    type="button"
                    class="text-muted-foreground rounded-ui border border-dashed p-2 text-left text-xs"
                    data-testid="home-review-gated"
                    (click)="open(f.id)"
                  >
                    {{ t('gated') }}
                  </button>
                } @else {
                  <app-md-text
                    class="line-clamp-3 text-[15px] leading-snug"
                    [text]="f.rating?.review ?? ''"
                  />
                }
                <a
                  class="mt-auto flex min-w-0 items-center gap-2 pt-2 text-xs"
                  [routerLink]="link(f)"
                >
                  <app-avatar
                    class="shrink-0"
                    [initials]="f.actor.initials"
                    [seed]="f.actor.id"
                    [color]="f.actor.color"
                    [size]="18"
                    [name]="f.actor.displayName"
                  />
                  <b class="shrink-0">{{ first(f) }}</b>
                  @if (f.rating?.s; as s) {
                    <app-score-badge class="shrink-0" [score]="s" />
                  }
                  <span class="text-muted-foreground truncate">{{ f.title?.title }}</span>
                  <span class="text-faint ml-auto shrink-0">{{ f.at | relativeTime: lang() }}</span>
                </a>
              </div>
            </article>
          }
        </div>
        @if (bare().length) {
          <div class="label mt-4 mb-2">{{ t('bare') }}</div>
          <div class="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            @for (f of bare(); track f.id) {
              <a
                class="hover:bg-secondary -mx-1 flex min-w-0 items-center gap-2.5 rounded-ui border-b px-1 py-2"
                [routerLink]="link(f)"
                data-testid="home-rating"
              >
                @if (f.title?.poster; as p) {
                  <img
                    class="aspect-[2/3] w-7 shrink-0 rounded object-cover"
                    [src]="tmdb + 'w92' + p"
                    alt=""
                  />
                } @else {
                  <span class="bg-secondary block aspect-[2/3] w-7 shrink-0 rounded"></span>
                }
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-semibold">{{ f.title?.title }}</span>
                  <span class="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
                    <span class="truncate">{{ f.actor.displayName }}</span>
                    <span class="text-faint shrink-0">· {{ f.at | relativeTime: lang() }}</span>
                  </span>
                </span>
                @if (f.rating?.s; as s) {
                  <app-score-badge class="shrink-0" [score]="s" />
                }
              </a>
            }
          </div>
        }
        <a
          hlmBtn
          variant="secondary"
          size="sm"
          class="mt-3 w-full"
          routerLink="/feed"
          [queryParams]="{ types: 'ratings,reviews' }"
        >
          {{ t('allReviews') }} <ng-icon name="lucideChevronRight" size="12" />
        </a>
      }
    </section>
  `,
})
export class HomeReviews {
  private readonly api = inject(SocialApi);
  private readonly group = inject(CurrentGroup);
  protected readonly lang = inject(Language).current;
  protected readonly tmdb = TMDB;

  /** "Mijn reviewers": only the people you pinned. */
  protected readonly pinned = signal(false);
  protected readonly page = resource({
    params: () => {
      const group = this.group.slug();
      return group ? { group, pinned: this.pinned() } : undefined;
    },
    loader: ({ params }) => this.api.feed(homeReviewsQuery(params.group, params.pinned)),
  });
  /** What the home route preloaded (core/preload.ts), for the first render. */
  protected readonly preloaded = preloadedFor(() => {
    const group = this.group.slug();
    // the route only starts the unpinned list
    return group && !this.pinned() ? this.api.feedCall(homeReviewsQuery(group)) : null;
  });
  protected readonly items = computed(() =>
    scored((valueOr(this.page, null) ?? this.preloaded())?.items ?? []),
  );
  protected readonly withText = computed(() =>
    this.items()
      .filter((f) => f.rating?.review)
      .slice(0, WITH_TEXT),
  );
  protected readonly bare = computed(() =>
    this.items()
      .filter((f) => !f.rating?.review)
      .slice(0, BARE),
  );
  protected readonly opened = signal<ReadonlySet<number>>(new Set());

  protected open(id: number): void {
    this.opened.update((s) => new Set([...s, id]));
  }

  protected first(f: FeedItem): string {
    return f.actor.displayName.split(' ')[0] ?? '';
  }

  protected link(f: FeedItem): unknown[] {
    return f.title ? titleLink(f.title) : ['/feed'];
  }
}

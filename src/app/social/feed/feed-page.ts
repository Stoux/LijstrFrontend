import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBookmark, lucideCheck, lucideExternalLink, lucideRefreshCw } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { CurrentGroup } from '../../core/auth/current-group';
import { LiveStream } from '../../core/live/live-stream';
import { feedSummary } from '../../core/api/fn/social/feed-summary';
import { preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { TitleWrites } from '../../shared/titles/title-writes';
import { Avatar } from '../../shared/ui/avatar';
import { TMDB } from '../../shared/ui/tmdb';
import { SocialApi } from '../data/social-api';
import { FEED_TYPES, type FeedItem, type FeedSummary, type FeedType } from '../data/social-models';
import { FeedItemView, titleLink } from './feed-item';

const TEXT_ONLY: FeedType[] = ['reviews', 'comments', 'episodes'];

/**
 * The feed (prototype feed.html): one chronological list over all your groups, bundled by the
 * server, filter chips (desktop: checkboxes with counts), a sidebar with this week, who's
 * watching what and the most reacted. A `feed` event on the live stream offers a refresh
 * instead of moving the list under your thumb.
 */
@Component({
  selector: 'app-feed-page',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports, Avatar, FeedItemView],
  providers: [provideIcons({ lucideBookmark, lucideCheck, lucideExternalLink, lucideRefreshCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      *transloco="let t; prefix: 'social.feed'"
      class="max-w-6xl px-4 py-6 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10 lg:px-8 xl:grid-cols-[minmax(0,1fr)_340px]"
    >
      <div class="min-w-0">
        <h1 class="h-display text-4xl lg:text-5xl">{{ t('title') }}</h1>
        <p class="text-muted-foreground text-sm">{{ t('intro') }}</p>

        <div
          class="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 text-xs lg:hidden [&>*]:shrink-0"
          role="group"
          [attr.aria-label]="t('show')"
        >
          @for (type of types; track type) {
            <button
              type="button"
              class="chip py-1.5!"
              [class.chip-on]="on().includes(type)"
              [attr.aria-pressed]="on().includes(type)"
              (click)="toggle(type)"
            >
              {{ t('types.' + type) }}
            </button>
          }
        </div>

        @if (fresh()) {
          <button
            hlmBtn
            size="sm"
            type="button"
            class="sticky top-16 z-10 mx-auto mt-3 flex"
            data-testid="feed-fresh"
            (click)="refresh()"
          >
            <ng-icon name="lucideRefreshCw" size="12" /> {{ t('fresh') }}
          </button>
        }

        @if (page.isLoading() && !first() && !items().length) {
          <div class="mt-4 space-y-3" aria-busy="true">
            @for (i of [1, 2, 3, 4, 5]; track i) {
              <div class="skeleton h-14"></div>
            }
          </div>
        } @else if (!items().length) {
          <div class="py-16 text-center" data-testid="feed-empty">
            <div class="text-4xl">🌵</div>
            <h2 class="h-display mt-2 text-2xl">{{ t('empty.title') }}</h2>
            <p class="text-muted-foreground mx-auto mt-1 max-w-sm text-sm">{{ t('empty.text') }}</p>
          </div>
        } @else {
          <div class="mt-2 divide-y" data-testid="feed">
            @for (item of items(); track item.id) {
              <app-feed-item [item]="item" data-testid="feed-item" (act)="acting.set($event)" />
            }
          </div>
          @if (next()) {
            <div class="pt-6 text-center">
              <button
                hlmBtn
                variant="secondary"
                type="button"
                [disabled]="loadingMore()"
                (click)="loadMore()"
              >
                {{ t('more') }}
              </button>
            </div>
          }
        }
      </div>

      <aside class="hidden lg:block" data-testid="feed-sidebar">
        <div class="sticky top-6 space-y-6">
          <section class="card p-4">
            <div class="label mb-2">{{ t('show') }}</div>
            @for (type of types; track type) {
              <label class="flex cursor-pointer items-center gap-2.5 py-1 text-sm">
                <input
                  type="checkbox"
                  class="accent-primary"
                  [checked]="on().includes(type)"
                  (change)="toggle(type)"
                />
                <span class="flex-1">{{ t('types.' + type) }}</span>
                <span class="text-muted-foreground num text-xs">{{ counts()[type] ?? '' }}</span>
              </label>
            }
            <div class="mt-2 flex gap-3 text-xs">
              <button type="button" class="link" (click)="setTypes(allTypes)">
                {{ t('all') }}
              </button>
              <button type="button" class="link" (click)="setTypes(textOnly)">
                {{ t('textOnly') }}
              </button>
            </div>
          </section>
          @if (summary(); as s) {
            <section class="card p-4">
              <div class="label mb-2">{{ t('week.title') }}</div>
              <div class="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div class="h-display num text-3xl">{{ s.week.ratings }}</div>
                  <div class="text-muted-foreground text-[11px]">{{ t('week.ratings') }}</div>
                </div>
                <div>
                  <div class="h-display num text-3xl">{{ s.week.episodes }}</div>
                  <div class="text-muted-foreground text-[11px]">{{ t('week.episodes') }}</div>
                </div>
                <div>
                  <div class="h-display num text-3xl">{{ s.week.comments }}</div>
                  <div class="text-muted-foreground text-[11px]">{{ t('week.comments') }}</div>
                </div>
              </div>
              @if (s.week.busiest; as b) {
                <div class="text-muted-foreground mt-3 text-xs">
                  {{ t('week.busiest', { name: b.displayName.split(' ')[0] }) }}
                </div>
              }
            </section>
            @if (s.watching.length) {
              <section class="card p-4">
                <div class="label mb-2">{{ t('watching') }}</div>
                <div class="space-y-2.5">
                  @for (w of s.watching; track w.show.id) {
                    <a [routerLink]="titleLink(w.show)" class="flex items-center gap-2.5 text-sm">
                      @if (w.show.poster) {
                        <img
                          class="aspect-[2/3] w-8 rounded-ui object-cover"
                          [src]="tmdb + 'w92' + w.show.poster"
                          alt=""
                        />
                      }
                      <span class="min-w-0 flex-1 truncate font-semibold">{{ w.show.title }}</span>
                      <span class="flex -space-x-1.5">
                        @for (p of w.people.slice(0, 4); track p.id) {
                          <app-avatar
                            [initials]="p.initials"
                            [seed]="p.id"
                            [color]="p.color"
                            [size]="20"
                          />
                        }
                      </span>
                    </a>
                  }
                </div>
              </section>
            }
            @if (s.mostReactions.length) {
              <section class="card p-4">
                <div class="label mb-2">{{ t('hot') }}</div>
                <div class="space-y-2.5">
                  @for (f of s.mostReactions; track f.id) {
                    <div class="text-sm">
                      <b>{{ f.actor.displayName.split(' ')[0] }}</b>
                      <span class="text-muted-foreground"> {{ t('about') }} </span>
                      @if (f.title) {
                        <a class="font-semibold" [routerLink]="titleLink(f.title)">{{
                          f.title.title
                        }}</a>
                      }
                      <span class="text-muted-foreground text-xs">
                        @for (r of f.reactions; track r.emoji) {
                          {{ r.emoji }}{{ r.count }}
                        }
                      </span>
                    </div>
                  }
                </div>
              </section>
            }
          }
        </div>
      </aside>

      @if (acting(); as f) {
        <button
          type="button"
          tabindex="-1"
          class="fixed inset-0 z-50 cursor-default bg-black/60"
          [attr.aria-label]="t('close')"
          (click)="acting.set(null)"
        ></button>
        <div
          class="bg-card fixed inset-x-0 bottom-0 z-50 rounded-t-2xl p-5 pb-8 lg:inset-x-auto lg:bottom-8 lg:left-1/2 lg:w-[420px] lg:-translate-x-1/2 lg:rounded-2xl"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="f.title?.title"
          data-testid="feed-actions"
          (keydown.escape)="acting.set(null)"
        >
          <div class="font-semibold">{{ f.title?.title }}</div>
          <div class="mt-4 grid grid-cols-3 gap-2">
            <button
              hlmBtn
              variant="secondary"
              type="button"
              class="h-auto flex-col py-3"
              (click)="seen(f)"
            >
              <ng-icon name="lucideCheck" size="18" /><span class="text-xs">{{ t('seen') }}</span>
            </button>
            <button
              hlmBtn
              variant="secondary"
              type="button"
              class="h-auto flex-col py-3"
              (click)="want(f)"
            >
              <ng-icon name="lucideBookmark" size="18" /><span class="text-xs">{{
                t('want')
              }}</span>
            </button>
            <button
              hlmBtn
              variant="secondary"
              type="button"
              class="h-auto flex-col py-3"
              (click)="openTitle(f)"
            >
              <ng-icon name="lucideExternalLink" size="18" /><span class="text-xs">{{
                t('open')
              }}</span>
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class FeedPage {
  private readonly api = inject(SocialApi);
  private readonly live = inject(LiveStream);
  private readonly writes = inject(TitleWrites);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly types = FEED_TYPES;
  protected readonly allTypes = [...FEED_TYPES];
  protected readonly textOnly = TEXT_ONLY;
  protected readonly tmdb = TMDB;
  protected readonly titleLink = titleLink;

  /** `?types=ratings,reviews` opens the feed as review history (from the dashboard). */
  protected readonly on = signal<FeedType[]>(this.initialTypes());
  private readonly reload = signal(0);
  /** Launch UI has one group; the feed API takes it as the filter. */
  private readonly group = inject(CurrentGroup);
  protected readonly page = resource({
    params: () => {
      const group = this.group.slug();
      return group ? { group, types: this.on(), tick: this.reload() } : undefined;
    },
    loader: ({ params }) =>
      this.api.feed({
        group: params.group,
        types: params.types.length === FEED_TYPES.length ? undefined : params.types,
      }),
  });
  private readonly summaryRes = resource({
    params: () => this.group.slug() ?? undefined,
    loader: ({ params }) => this.api.feedSummary(params),
  });
  /** What the route preloaded (core/preload.ts), for the first render: the unfiltered feed. */
  protected readonly first = preloadedFor(() => {
    const group = this.group.slug();
    return group && this.on().length === FEED_TYPES.length ? this.api.feedCall({ group }) : null;
  });
  private readonly firstSummary = preloadedFor(() => {
    const group = this.group.slug();
    return group ? ([feedSummary, { group }] as const) : null;
  });
  protected readonly summary = computed<FeedSummary | null>(
    () => valueOr(this.summaryRes, null) ?? this.firstSummary() ?? null,
  );
  protected readonly counts = computed(() => this.summary()?.counts ?? {});

  private readonly shown = computed(() => valueOr(this.page, null) ?? this.first() ?? null);
  private readonly extra = linkedSignal<{ items: FeedItem[]; next: string | null }>(() => ({
    items: [],
    next: this.shown()?.next ?? null,
  }));
  protected readonly items = computed(() => [
    ...(this.shown()?.items ?? []),
    ...this.extra().items,
  ]);
  protected readonly next = computed(() => this.extra().next);
  protected readonly loadingMore = signal(false);
  protected readonly fresh = signal(false);
  protected readonly acting = signal<FeedItem | null>(null);

  constructor() {
    let first = true;
    effect(() => {
      const event = this.live.feed();
      if (first) {
        first = false;
        return;
      }
      if (event) untracked(() => this.fresh.set(true));
    });
  }

  private initialTypes(): FeedType[] {
    const raw = this.route.snapshot.queryParamMap.get('types');
    const picked = raw
      ?.split(',')
      .filter((x): x is FeedType => (FEED_TYPES as readonly string[]).includes(x));
    return picked?.length ? picked : [...FEED_TYPES];
  }

  protected toggle(type: FeedType): void {
    const on = this.on();
    this.setTypes(on.includes(type) ? on.filter((x) => x !== type) : [...on, type]);
  }

  protected setTypes(types: FeedType[]): void {
    this.on.set(FEED_TYPES.filter((x) => types.includes(x)));
  }

  protected refresh(): void {
    this.fresh.set(false);
    this.reload.update((n) => n + 1);
    this.summaryRes.reload();
    window.scrollTo({ top: 0 });
  }

  protected async loadMore(): Promise<void> {
    const before = this.next();
    const group = this.group.slug();
    if (!before || !group) return;
    this.loadingMore.set(true);
    try {
      const page = await this.api.feed({ group, types: this.on(), before });
      this.extra.update((x) => ({ items: [...x.items, ...page.items], next: page.next ?? null }));
    } finally {
      this.loadingMore.set(false);
    }
  }

  protected seen(f: FeedItem): void {
    this.acting.set(null);
    if (f.title) void this.router.navigate([...titleLink(f.title), 'loggen']);
  }

  protected want(f: FeedItem): void {
    this.acting.set(null);
    if (f.title) void this.writes.setState(f.title.id, { w: true }, null);
  }

  protected openTitle(f: FeedItem): void {
    this.acting.set(null);
    if (f.title) void this.router.navigate(titleLink(f.title));
  }
}

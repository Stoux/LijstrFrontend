import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { CurrentGroup } from '../../core/auth/current-group';
import { Language } from '../../core/i18n/i18n';
import { preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { Avatar } from '../../shared/ui/avatar';
import { RelativeTimePipe } from '../../shared/ui/relative-time.pipe';
import { ScoreBadge } from '../../shared/ui/score-badge';
import { TMDB } from '../../shared/ui/tmdb';
import { SocialApi } from '../data/social-api';
import type { FeedItem } from '../data/social-models';
import { titleLink } from '../feed/feed-item';
import { socialScope } from '../social-scope';

const ROWS = 10;

/**
 * Home's Feed block (prototype dashboard): the ten latest lines, one row each with the poster;
 * the full feed (texts, reactions, threads) is one tap away.
 */
@Component({
  selector: 'app-home-feed',
  imports: [
    RouterLink,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    Avatar,
    RelativeTimePipe,
    ScoreBadge,
  ],
  providers: [socialScope, provideIcons({ lucideChevronRight })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section *transloco="let t; prefix: 'social.feed'" data-testid="home-feed">
      <div class="mb-2 flex items-end justify-between">
        <h2 class="h-display text-2xl">{{ t('title') }}</h2>
        <a routerLink="/feed" class="label hover:text-foreground">{{ t('all') }}</a>
      </div>
      @if (page.isLoading() && !preloaded() && !items().length) {
        <div class="skeleton h-40" aria-busy="true"></div>
      } @else if (!items().length) {
        <p class="text-muted-foreground text-sm">{{ t('homeEmpty') }}</p>
      } @else {
        <div class="divide-y">
          @for (f of items(); track f.id) {
            <a
              class="hover:bg-secondary -mx-1 flex items-center gap-3 rounded-ui px-1 py-2.5 text-sm"
              [routerLink]="f.title ? link(f) : '/feed'"
              data-testid="home-feed-row"
            >
              <app-avatar
                class="shrink-0"
                [initials]="f.actor.initials"
                [seed]="f.actor.id"
                [color]="f.actor.color"
                [size]="28"
                [name]="f.actor.displayName"
              />
              <span class="min-w-0 flex-1">
                <span class="block truncate">
                  @if (f.bundle && f.bundle.count > 1 && f.kind !== 'episodes') {
                    <b>{{ t('bundle.people', { n: f.bundle.count }) }}</b>
                    <span class="text-muted-foreground">
                      {{ f.season ? t('bundle.season', { n: f.season }) : t('bundle.rated') }}</span
                    >
                  } @else {
                    <b>{{ first(f) }}</b>
                    <span class="text-muted-foreground">
                      @if (f.bundle && f.bundle.count > 1) {
                        {{ t('bundle.episodes', { n: f.bundle.count }) }}
                      } @else {
                        {{ t('verb.' + f.kind, { n: f.season ?? '', list: f.list?.name ?? '' }) }}
                      }
                    </span>
                  }
                </span>
                @if (f.title) {
                  <span class="block truncate font-semibold">{{ f.title.title }}</span>
                }
              </span>
              @if (f.rating?.s; as s) {
                <app-score-badge class="shrink-0" [score]="s" />
              }
              <span class="text-faint w-10 shrink-0 text-right text-[11px]">{{
                f.at | relativeTime: lang()
              }}</span>
              @if (f.title?.poster; as p) {
                <img
                  class="aspect-[2/3] w-8 shrink-0 rounded object-cover"
                  [src]="tmdb + 'w92' + p"
                  alt=""
                />
              }
            </a>
          }
        </div>
        <a hlmBtn variant="secondary" size="sm" class="mt-3 w-full" routerLink="/feed">
          {{ t('full') }} <ng-icon name="lucideChevronRight" size="12" />
        </a>
      }
    </section>
  `,
})
export class HomeFeed {
  private readonly api = inject(SocialApi);
  private readonly group = inject(CurrentGroup);
  protected readonly lang = inject(Language).current;
  protected readonly tmdb = TMDB;

  protected readonly page = resource({
    params: () => this.group.slug() ?? undefined,
    loader: ({ params }) => this.api.feed({ group: params }),
  });
  /** What the home route preloaded (core/preload.ts), for the first render. */
  protected readonly preloaded = preloadedFor(() => {
    const group = this.group.slug();
    return group ? this.api.feedCall({ group }) : null;
  });
  protected readonly items = computed(
    () => (valueOr(this.page, null) ?? this.preloaded())?.items.slice(0, ROWS) ?? [],
  );

  protected first(f: FeedItem): string {
    return f.actor.displayName.split(' ')[0] ?? '';
  }

  protected link(f: FeedItem): unknown[] {
    return f.title ? titleLink(f.title) : ['/feed'];
  }
}

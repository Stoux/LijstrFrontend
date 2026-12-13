import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { getGroup } from '../core/api/fn/groups/get-group';
import { groupCounts } from '../core/api/fn/groups/group-counts';
import { LAUNCH_GROUP_SLUG } from '../core/config';
import { apiContext } from '../core/http/api-context';
import { Language } from '../core/i18n/i18n';
import { valueOr } from '../core/resource';
import { GuestArt } from '../shared/guest/guest-art';
import { monogram } from '../shared/ui/monogram';
import { TMDB } from '../shared/ui/tmdb';
import { Wordmark } from '../shared/ui/wordmark';

/**
 * Logged-out front page: splash + a card to the public group (Leon, 10 Dec), over a wall of the
 * group's posters (a soft glow when the group is private).
 */
@Component({
  selector: 'app-landing-page',
  imports: [RouterLink, TranslocoDirective, HlmButtonImports, Wordmark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main
      *transloco="let t; prefix: 'landing'"
      class="relative grid min-h-dvh place-items-center overflow-hidden px-6"
    >
      @if (art.posters().length) {
        <div
          class="absolute inset-0 grid scale-125 -rotate-[8deg] grid-cols-4 gap-1 opacity-25 sm:grid-cols-8"
          aria-hidden="true"
          data-testid="poster-wall"
        >
          @for (p of art.posters(); track p) {
            <img
              class="aspect-[2/3] w-full rounded-ui object-cover"
              [src]="tmdb + 'w185' + p"
              alt=""
            />
          }
        </div>
        <div
          class="absolute inset-0"
          aria-hidden="true"
          style="background: radial-gradient(circle at center, color-mix(in oklab, var(--background) 70%, transparent), var(--background) 70%)"
        ></div>
      } @else {
        <div
          class="absolute inset-0"
          aria-hidden="true"
          style="background: radial-gradient(50% 40% at 50% 45%, color-mix(in oklab, var(--primary) 18%, transparent), transparent 70%)"
        ></div>
      }
      <div class="relative max-w-md text-center">
        <h1 class="text-6xl lg:text-7xl"><app-wordmark /></h1>
        <p class="text-muted-foreground mt-4 text-lg">{{ t('tagline') }}</p>
        <div class="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <a hlmBtn size="lg" class="px-8" routerLink="/login">{{ t('login') }}</a>
          <a hlmBtn size="lg" variant="secondary" class="px-8" routerLink="/uitnodiging">{{
            t('invite')
          }}</a>
        </div>
        @if (data(); as g) {
          @if (g.public) {
            <a
              [routerLink]="['/groep', g.slug]"
              class="card mt-8 inline-flex items-center gap-3 px-4 py-3 text-left"
              data-testid="public-group-card"
            >
              <span
                class="bg-primary text-primary-foreground grid size-10 place-items-center rounded-ui font-bold"
              >
                {{ badge() }}
              </span>
              <span>
                <span class="block text-sm font-semibold">{{
                  t('viewGroup', { name: g.name })
                }}</span>
                <span class="text-muted-foreground block text-xs" data-testid="public-group-counts">
                  {{ t('publicList') }}
                  @if (counts(); as c) {
                    · {{ t('films', { n: number(c.films) }) }}
                    @if (g.showsEnabled) {
                      · {{ t('shows', { n: number(c.shows) }) }}
                    }
                  }
                </span>
              </span>
              <span class="text-muted-foreground ml-2" aria-hidden="true">›</span>
            </a>
          }
        }
        <p class="text-faint mt-6 text-xs">{{ t('inviteOnly') }}</p>
      </div>
      <a routerLink="/over" class="text-faint absolute right-4 bottom-4 text-xs">{{
        t('about')
      }}</a>
    </main>
  `,
})
export class LandingPage {
  private readonly api = inject(Api);
  protected readonly art = inject(GuestArt);
  protected readonly tmdb = TMDB;

  protected readonly group = resource({
    loader: () =>
      this.api.invoke(
        getGroup,
        { slug: LAUNCH_GROUP_SLUG },
        apiContext({ inline: ['not_found'], noRecovery: true }),
      ),
  });
  protected readonly data = computed(() => valueOr(this.group, null));
  protected readonly badge = computed(() => monogram(this.data()?.name ?? ''));

  private readonly lang = inject(Language).current;
  /** "1.915 films · 139 series" on the card, only for a public group. */
  private readonly loadedCounts = resource({
    params: () => (this.data()?.public ? this.data()?.slug : undefined),
    loader: ({ params }) =>
      this.api.invoke(groupCounts, { slug: params }, apiContext({ quiet: true, noRecovery: true })),
  });
  protected readonly counts = computed(() => valueOr(this.loadedCounts, null));

  protected number(n: number): string {
    return n.toLocaleString(this.lang());
  }
}

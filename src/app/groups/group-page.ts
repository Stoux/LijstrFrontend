import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Api } from '../core/api/api';
import { groupCounts } from '../core/api/fn/groups/group-counts';
import { Auth } from '../core/auth/auth';
import { PublicGroup } from '../core/auth/current-group';
import { apiContext } from '../core/http/api-context';
import { Language } from '../core/i18n/i18n';
import { valueOr } from '../core/resource';
import { Avatar } from '../shared/ui/avatar';
import { monogram } from '../shared/ui/monogram';

/**
 * A group's page (Leon, 10 Dec): a thin header plus Films / Series cards with their counts that
 * open the real list views, read-only. Your own group's cards go to the app's lists instead.
 */
@Component({
  selector: 'app-group-page',
  imports: [RouterLink, TranslocoDirective, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (current.detail(); as g) {
      <section *transloco="let t; prefix: 'groups'" class="mx-auto max-w-5xl px-4 py-6 lg:px-8">
        <div class="flex flex-wrap items-center gap-4">
          <span
            class="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center rounded-card text-xl font-bold"
            aria-hidden="true"
          >
            {{ badge() }}
          </span>
          <div class="min-w-0 flex-1 break-words">
            <div class="label">{{ g.public ? t('public') : t('group') }}</div>
            <h1 class="h-display text-4xl">{{ g.name }}</h1>
          </div>
        </div>
        <div class="mt-3 flex -space-x-1.5" data-testid="group-members">
          @for (member of g.members; track member.id) {
            <app-avatar
              [initials]="member.initials"
              [seed]="member.id"
              [color]="member.color"
              [name]="member.displayName"
            />
          }
        </div>

        <div class="mt-6 grid gap-4 sm:grid-cols-2">
          @if (g.moviesEnabled) {
            <a
              class="card hover:bg-surface-2 p-5"
              [routerLink]="mine() ? '/films' : 'films'"
              data-testid="group-films"
            >
              <div class="label">{{ t('films') }}</div>
              @if (counts(); as c) {
                <div class="h-display text-5xl tabular-nums" data-testid="group-films-count">
                  {{ number(c.films) }}
                </div>
              }
              <div class="text-muted-foreground mt-1 text-sm">
                {{ t('filmsText', { n: counts()?.members ?? g.members.length }) }}
              </div>
              <div class="mt-3 text-sm font-semibold">{{ t('open') }} ›</div>
            </a>
          }
          @if (g.showsEnabled) {
            <a
              class="card hover:bg-surface-2 p-5"
              [routerLink]="mine() ? '/series' : 'series'"
              data-testid="group-series"
            >
              <div class="label">{{ t('series') }}</div>
              @if (counts(); as c) {
                <div class="h-display text-5xl tabular-nums" data-testid="group-series-count">
                  {{ number(c.shows) }}
                </div>
              }
              <div class="text-muted-foreground mt-1 text-sm">{{ t('seriesText') }}</div>
              <div class="mt-3 text-sm font-semibold">{{ t('open') }} ›</div>
            </a>
          }
        </div>
        @if (!auth.loggedIn()) {
          <p class="text-muted-foreground mt-4 text-xs">{{ t('readOnly') }}</p>
        }
      </section>
    }
  `,
})
export class GroupPage {
  protected readonly auth = inject(Auth);
  protected readonly current = inject(PublicGroup);
  private readonly api = inject(Api);
  private readonly lang = inject(Language).current;

  protected readonly badge = computed(() => monogram(this.current.detail()?.name ?? ''));
  /** Your own group: its lists are the app's. */
  protected readonly mine = computed(() => {
    const id = this.current.detail()?.id;
    return !!this.auth.me()?.groups.some((g) => g.id === id);
  });

  /** "1.915" films, "139" series, "van 9 leden" (public, like the page itself). */
  private readonly loadedCounts = resource({
    params: () => this.current.detail()?.slug,
    loader: ({ params }) =>
      this.api.invoke(groupCounts, { slug: params }, apiContext({ quiet: true, noRecovery: true })),
  });
  protected readonly counts = computed(() => valueOr(this.loadedCounts, null));

  protected number(n: number): string {
    return n.toLocaleString(this.lang());
  }
}

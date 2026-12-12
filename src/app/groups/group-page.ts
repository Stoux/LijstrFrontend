import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { getGroup } from '../core/api/fn/groups/get-group';
import { Auth } from '../core/auth/auth';
import { apiContext } from '../core/http/api-context';
import { valueOr } from '../core/resource';
import { Avatar } from '../shared/ui/avatar';
import { monogram } from '../shared/ui/monogram';

/**
 * A group's page: header + members. The Films / Series cards that open the read-only lists come
 * with M3. Private and unknown groups give the same 404, on purpose.
 */
@Component({
  selector: 'app-group-page',
  imports: [RouterLink, TranslocoDirective, HlmButtonImports, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t; prefix: 'groups'" class="mx-auto max-w-5xl px-4 py-6 lg:px-8">
      @if (group.isLoading()) {
        <div class="flex items-center gap-4" aria-busy="true">
          <div class="skeleton size-14"></div>
          <div class="flex-1 space-y-2">
            <div class="skeleton h-3 w-24"></div>
            <div class="skeleton h-9 w-1/2"></div>
          </div>
        </div>
      } @else if (data(); as g) {
        <div class="flex flex-wrap items-center gap-4">
          <span
            class="bg-primary text-primary-foreground grid size-14 place-items-center rounded-card text-xl font-bold"
            aria-hidden="true"
          >
            {{ badge() }}
          </span>
          <div class="min-w-0 flex-1">
            <div class="label">{{ g.public ? t('public') : t('group') }}</div>
            <h1 class="h-display text-4xl">{{ g.name }}</h1>
          </div>
        </div>
        <div class="mt-3 flex -space-x-1.5" data-testid="group-members">
          @for (member of g.members; track member.id) {
            <app-avatar
              [initials]="member.initials"
              [seed]="member.id"
              [name]="member.displayName"
            />
          }
        </div>
        @if (!auth.loggedIn()) {
          <p class="text-muted-foreground mt-6 text-xs">{{ t('readOnly') }}</p>
        }
      } @else {
        <div class="py-20 text-center" data-testid="group-not-found">
          <div class="h-display text-faint text-8xl" aria-hidden="true">404</div>
          <h1 class="h-display mt-2 text-2xl">{{ t('notFound') }}</h1>
          <p class="text-muted-foreground mt-2 text-sm">{{ t('notFoundText') }}</p>
          <a hlmBtn variant="secondary" class="mt-5" routerLink="/">{{ t('toLanding') }}</a>
        </div>
      }
    </section>
  `,
})
export class GroupPage {
  private readonly api = inject(Api);
  protected readonly auth = inject(Auth);

  readonly slug = input.required<string>();

  protected readonly group = resource({
    params: () => this.slug(),
    loader: ({ params }) =>
      this.api.invoke(getGroup, { slug: params }, apiContext({ inline: ['not_found'] })),
  });
  protected readonly data = computed(() => valueOr(this.group, null));
  protected readonly badge = computed(() => monogram(this.data()?.name ?? ''));
}

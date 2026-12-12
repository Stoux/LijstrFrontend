import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  resource,
} from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { getGroup } from '../core/api/fn/groups/get-group';
import { PublicGroup } from '../core/auth/current-group';
import { apiContext } from '../core/http/api-context';
import { valueOr } from '../core/resource';

/**
 * `/groep/:slug` and its read-only lists: loads the group once for the page and the lists under
 * it (they read it through `CurrentGroup`). Private and unknown groups give the same 404, on
 * purpose. Not for search engines.
 */
@Component({
  selector: 'app-group-host',
  imports: [RouterOutlet, RouterLink, TranslocoDirective, HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (data()) {
      <router-outlet />
    } @else if (group.isLoading()) {
      <div class="mx-auto flex max-w-5xl items-center gap-4 px-4 py-6 lg:px-8" aria-busy="true">
        <div class="skeleton size-14"></div>
        <div class="flex-1 space-y-2">
          <div class="skeleton h-3 w-24"></div>
          <div class="skeleton h-9 w-1/2"></div>
        </div>
      </div>
    } @else {
      <div
        *transloco="let t; prefix: 'groups'"
        class="py-20 text-center"
        data-testid="group-not-found"
      >
        <div class="h-display text-faint text-8xl" aria-hidden="true">404</div>
        <h1 class="h-display mt-2 text-2xl">{{ t('notFound') }}</h1>
        <p class="text-muted-foreground mt-2 text-sm">{{ t('notFoundText') }}</p>
        <a hlmBtn variant="secondary" class="mt-5" routerLink="/">{{ t('toLanding') }}</a>
      </div>
    }
  `,
})
export class GroupHost {
  private readonly api = inject(Api);
  private readonly current = inject(PublicGroup);

  readonly slug = input.required<string>();

  protected readonly group = resource({
    params: () => this.slug(),
    loader: ({ params }) =>
      this.api.invoke(
        getGroup,
        { slug: params },
        apiContext({ inline: ['not_found'], noRecovery: true }),
      ),
  });
  protected readonly data = computed(() => valueOr(this.group, null));

  constructor() {
    effect(() => this.current.detail.set(this.data()));
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex' });
    inject(DestroyRef).onDestroy(() => meta.removeTag('name="robots"'));
  }
}

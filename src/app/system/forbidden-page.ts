import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLock } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';

const FEATURES = ['movies', 'shows', 'integrations', 'admin'];

/** No access; `?wat=` (set by `requirePermission`) names the part that's off for you. */
@Component({
  selector: 'app-forbidden-page',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports],
  providers: [provideIcons({ lucideLock })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'system'"
      class="grid min-h-[70vh] place-items-center px-4 py-6 text-center lg:px-8"
      data-testid="forbidden"
    >
      <div class="max-w-md">
        <div
          class="bg-secondary text-muted-foreground mx-auto grid size-16 place-items-center rounded-full"
        >
          <ng-icon name="lucideLock" size="28" />
        </div>
        <h1 class="h-display mt-4 text-3xl">{{ t(key() + 'title') }}</h1>
        <p class="text-muted-foreground mt-2">{{ t(key() + 'text') }}</p>
        <div class="mt-6 flex justify-center gap-2">
          <a hlmBtn routerLink="/">{{ t('toHome') }}</a>
        </div>
      </div>
    </section>
  `,
})
export class ForbiddenPage {
  readonly wat = input<string>();
  protected readonly key = computed(() => {
    const feature = this.wat();
    return feature && FEATURES.includes(feature) ? `forbidden.${feature}.` : 'forbidden.';
  });
}

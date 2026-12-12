import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink, TranslocoDirective, HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t"
      class="grid min-h-[70vh] place-items-center px-4 py-6 text-center lg:px-8"
    >
      <div>
        <div class="h-display text-faint text-[9rem] leading-none" aria-hidden="true">404</div>
        <h1 class="h-display mt-2 text-3xl">{{ t('system.notFound.title') }}</h1>
        <p class="text-muted-foreground mt-2">{{ t('system.notFound.text') }}</p>
        <div class="mt-6 flex justify-center gap-2">
          <a hlmBtn routerLink="/">{{ t('system.toHome') }}</a>
          <a hlmBtn variant="secondary" routerLink="/zoeken">{{ t('nav.search') }}</a>
        </div>
      </div>
    </section>
  `,
})
export class NotFoundPage {}

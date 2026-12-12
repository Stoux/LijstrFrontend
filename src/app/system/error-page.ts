import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Auth } from '../core/auth/auth';
import { Feedback } from '../shared/feedback/feedback';

/**
 * A page that failed to open (shown in place, the URL stays): usually a new deploy replaced the
 * page's code, so retry = reload. `ref` is the Sentry tag; feedback is pre-filled with it.
 */
@Component({
  selector: 'app-error-page',
  imports: [RouterLink, TranslocoDirective, TranslocoPipe, HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'system.error'"
      class="grid min-h-[70vh] place-items-center px-4 py-6 text-center lg:px-8"
      data-testid="error-page"
    >
      <div class="max-w-md">
        <div class="text-6xl" aria-hidden="true">🎞️🔥</div>
        <h1 class="h-display mt-4 text-3xl">{{ t('title') }}</h1>
        <p class="text-muted-foreground mt-2">{{ soort() === 'chunk' ? t('chunk') : t('text') }}</p>
        @if (ref(); as r) {
          <div class="card text-muted-foreground mt-4 p-3 text-left font-mono text-xs">
            {{ t('reference', { ref: r }) }}
          </div>
        }
        <div class="mt-6 flex flex-wrap justify-center gap-2">
          <button hlmBtn type="button" (click)="reload()">{{ t('retry') }}</button>
          <a hlmBtn variant="secondary" routerLink="/">{{ 'system.toHome' | transloco }}</a>
        </div>
        @if (auth.loggedIn()) {
          <button
            type="button"
            class="text-muted-foreground mt-4 text-sm underline"
            (click)="feedback.open()"
          >
            {{ t('feedback') }}
          </button>
        }
      </div>
    </section>
  `,
})
export class ErrorPage {
  readonly soort = input<string>();
  readonly ref = input<string>();
  protected readonly auth = inject(Auth);
  protected readonly feedback = inject(Feedback);

  protected reload(): void {
    location.reload();
  }
}

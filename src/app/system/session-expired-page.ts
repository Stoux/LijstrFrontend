import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';

/** Stub: M1 turns this into re-login in place, keeping what was filled in. */
@Component({
  selector: 'app-session-expired-page',
  imports: [RouterLink, TranslocoDirective, HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t" class="grid min-h-[70vh] place-items-center px-4 py-6 lg:px-8">
      <div class="card w-full max-w-sm p-6">
        <h1 class="h-display text-3xl">{{ t('system.session.title') }}</h1>
        <p class="text-muted-foreground mt-2 text-sm">{{ t('system.session.text') }}</p>
        <a hlmBtn size="lg" class="mt-4 w-full" routerLink="/login">
          {{ t('system.session.login') }}
        </a>
      </div>
    </section>
  `,
})
export class SessionExpiredPage {}

import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Wordmark } from '../shared/ui/wordmark';

@Component({
  selector: 'app-login-page',
  imports: [TranslocoDirective, RouterLink, Wordmark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main
      *transloco="let t; prefix: 'account.login'"
      class="grid min-h-dvh place-items-center px-4"
    >
      <div class="card w-full max-w-sm p-6">
        <a routerLink="/" class="text-3xl"><app-wordmark /></a>
        <h1 class="h-display mt-6 text-3xl">{{ t('title') }}</h1>
        <p class="text-muted-foreground mt-2 text-sm">{{ t('intro') }}</p>
      </div>
    </main>
  `,
})
export class LoginPage {}

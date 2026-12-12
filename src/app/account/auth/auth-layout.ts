import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { GuestArt } from '../../shared/guest/guest-art';
import { TMDB } from '../../shared/ui/tmdb';
import { Wordmark } from '../../shared/ui/wordmark';

/**
 * Guest pages (login, reset, invite): art on the left from lg, the form on the right. The art is
 * a backdrop of the public group's favourite; a quiet brand panel when there's none.
 */
@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, RouterLink, Wordmark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="grid min-h-dvh lg:grid-cols-2">
      <div class="bg-surface relative hidden overflow-hidden lg:block" aria-hidden="true">
        @if (art.backdrop(); as backdrop) {
          <img
            class="absolute inset-0 size-full object-cover"
            [src]="tmdb + 'w1280' + backdrop"
            alt=""
            data-testid="login-backdrop"
          />
        } @else {
          <div
            class="absolute inset-0"
            style="background:
              radial-gradient(55% 45% at 28% 38%, color-mix(in oklab, var(--primary) 30%, transparent), transparent 70%),
              radial-gradient(40% 35% at 75% 80%, color-mix(in oklab, var(--primary) 12%, transparent), transparent 70%)"
          ></div>
          <div
            class="h-display text-foreground/5 absolute -bottom-10 -left-6 text-[18rem] leading-none select-none"
          >
            LIJSTR
          </div>
        }
        <div
          class="absolute inset-0"
          style="background: linear-gradient(270deg, var(--background) 0%, color-mix(in oklab, var(--background) 80%, transparent) 25%, transparent 60%)"
        ></div>
      </div>
      <div class="flex items-center justify-center px-6 py-12">
        <div class="w-full max-w-sm">
          <a routerLink="/" class="text-4xl"><app-wordmark /></a>
          <router-outlet />
        </div>
      </div>
    </main>
  `,
})
export class AuthLayout {
  protected readonly art = inject(GuestArt);
  protected readonly tmdb = TMDB;
}

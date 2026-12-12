import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Wordmark } from '../../shared/ui/wordmark';

/**
 * Guest pages (login, reset, invite): art on the left from lg, the form on the right. The
 * prototype's art is a TMDB backdrop; until the catalog exists (M2) it's a quiet brand panel.
 */
@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, RouterLink, Wordmark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="grid min-h-dvh lg:grid-cols-2">
      <div class="bg-surface relative hidden overflow-hidden lg:block" aria-hidden="true">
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
export class AuthLayout {}

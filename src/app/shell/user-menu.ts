import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideGlobe,
  lucideInfo,
  lucideMessageSquare,
  lucideMoon,
  lucideServer,
  lucideSettings,
  lucideShield,
  lucideSun,
  lucideUser,
} from '@ng-icons/lucide';
import { TranslocoPipe } from '@jsverse/transloco';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { Auth } from '../core/auth/auth';
import { LANGS, Language } from '../core/i18n/i18n';
import { Theme } from '../core/theme/theme';
import { Feedback } from '../shared/feedback/feedback';
import { Avatar } from '../shared/ui/avatar';

@Component({
  selector: 'app-user-menu',
  imports: [RouterLink, NgIcon, TranslocoPipe, HlmDropdownMenuImports, Avatar],
  providers: [
    provideIcons({
      lucideArrowLeft,
      lucideGlobe,
      lucideInfo,
      lucideMessageSquare,
      lucideMoon,
      lucideServer,
      lucideSettings,
      lucideShield,
      lucideSun,
      lucideUser,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (auth.me(); as me) {
      <button
        type="button"
        class="grid place-items-center rounded-full"
        [hlmDropdownMenuTrigger]="menu"
        [side]="side()"
        align="start"
        [attr.aria-label]="'shell.userMenu' | transloco"
        data-testid="user-menu"
      >
        <app-avatar [initials]="me.initials" [seed]="me.id" [color]="me.color" [size]="30" />
      </button>

      <ng-template #menu>
        <hlm-dropdown-menu class="w-56">
          <div class="px-2 py-2">
            <div class="font-semibold">{{ me.displayName }}</div>
            <div class="text-muted-foreground text-xs">
              &#64;{{ me.username }}{{ auth.can('admin') ? ' · admin' : '' }}
            </div>
          </div>
          <hlm-dropdown-menu-separator />
          <a hlmDropdownMenuItem routerLink="/account">
            <ng-icon name="lucideUser" />{{ 'shell.profile' | transloco }}
          </a>
          <a hlmDropdownMenuItem routerLink="/instellingen">
            <ng-icon name="lucideSettings" />{{ 'nav.settings' | transloco }}
          </a>
          @if (auth.can('integrations')) {
            <a hlmDropdownMenuItem routerLink="/instellingen/integraties">
              <ng-icon name="lucideServer" />{{ 'nav.integrations' | transloco }}
            </a>
          }
          @if (auth.can('admin')) {
            <a hlmDropdownMenuItem routerLink="/admin">
              <ng-icon name="lucideShield" />{{ 'nav.admin' | transloco }}
            </a>
          }
          <a hlmDropdownMenuItem routerLink="/over">
            <ng-icon name="lucideInfo" />{{ 'nav.about' | transloco }}
          </a>
          <button hlmDropdownMenuItem type="button" (triggered)="feedback.open()">
            <ng-icon name="lucideMessageSquare" />{{ 'feedback.menu' | transloco }}
          </button>
          <hlm-dropdown-menu-separator />
          <div class="flex items-center gap-2 px-2 py-1.5 text-sm">
            <ng-icon name="lucideGlobe" class="text-muted-foreground" />
            <span class="flex-1">{{ 'shell.language' | transloco }}</span>
            @for (lang of langs; track lang) {
              <button
                type="button"
                class="chip"
                [class.chip-on]="language.current() === lang"
                [attr.aria-pressed]="language.current() === lang"
                (click)="auth.setLanguage(lang)"
              >
                {{ lang }}
              </button>
            }
          </div>
          <button hlmDropdownMenuItem type="button" (triggered)="theme.toggle()">
            @if (theme.mode() === 'dark') {
              <ng-icon name="lucideSun" />{{ 'shell.lightMode' | transloco }}
            } @else {
              <ng-icon name="lucideMoon" />{{ 'shell.darkMode' | transloco }}
            }
          </button>
          <button
            hlmDropdownMenuItem
            type="button"
            class="text-muted-foreground"
            (triggered)="logout()"
          >
            <ng-icon name="lucideArrowLeft" />{{ 'shell.logout' | transloco }}
          </button>
        </hlm-dropdown-menu>
      </ng-template>
    } @else {
      <a
        routerLink="/login"
        [queryParams]="{ terug: url() }"
        class="bg-primary text-primary-foreground rounded-ui px-3 py-1.5 text-sm font-semibold"
        data-testid="visitor-login"
        >{{ 'nav.login' | transloco }}</a
      >
    }
  `,
})
export class UserMenu {
  private readonly router = inject(Router);
  readonly side = input<'top' | 'bottom'>('bottom');

  protected readonly auth = inject(Auth);
  protected readonly feedback = inject(Feedback);
  protected readonly langs = LANGS;
  protected readonly language = inject(Language);
  protected readonly theme = inject(Theme);
  /** A visitor logs in and comes back to the page they were on. */
  protected readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected async logout(): Promise<void> {
    await this.auth.logout();
    // 'reload': from Home the URL stays '/', and the routes must be matched again (canMatch)
    await this.router.navigateByUrl('/', { onSameUrlNavigation: 'reload' });
  }
}

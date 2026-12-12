import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideGlobe,
  lucideInfo,
  lucideMoon,
  lucideServer,
  lucideShield,
  lucideSun,
  lucideUser,
} from '@ng-icons/lucide';
import { TranslocoPipe } from '@jsverse/transloco';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { LANGS, Language } from '../core/i18n/i18n';
import { Theme } from '../core/theme/theme';

@Component({
  selector: 'app-user-menu',
  imports: [RouterLink, NgIcon, TranslocoPipe, HlmDropdownMenuImports],
  providers: [
    provideIcons({
      lucideGlobe,
      lucideInfo,
      lucideMoon,
      lucideServer,
      lucideShield,
      lucideSun,
      lucideUser,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="bg-secondary text-muted-foreground hover:text-foreground grid size-8 place-items-center rounded-full"
      [hlmDropdownMenuTrigger]="menu"
      [side]="side()"
      align="start"
      [attr.aria-label]="'shell.userMenu' | transloco"
      data-testid="user-menu"
    >
      <ng-icon name="lucideUser" size="18" />
    </button>

    <ng-template #menu>
      <hlm-dropdown-menu class="w-56">
        <a hlmDropdownMenuItem routerLink="/account">
          <ng-icon name="lucideUser" />{{ 'nav.account' | transloco }}
        </a>
        <a hlmDropdownMenuItem routerLink="/instellingen/integraties">
          <ng-icon name="lucideServer" />{{ 'nav.integrations' | transloco }}
        </a>
        <a hlmDropdownMenuItem routerLink="/admin">
          <ng-icon name="lucideShield" />{{ 'nav.admin' | transloco }}
        </a>
        <a hlmDropdownMenuItem routerLink="/over">
          <ng-icon name="lucideInfo" />{{ 'nav.about' | transloco }}
        </a>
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
              (click)="language.set(lang)"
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
      </hlm-dropdown-menu>
    </ng-template>
  `,
})
export class UserMenu {
  readonly side = input<'top' | 'bottom'>('bottom');

  protected readonly langs = LANGS;
  protected readonly language = inject(Language);
  protected readonly theme = inject(Theme);
}

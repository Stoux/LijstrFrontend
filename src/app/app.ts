import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HlmToaster } from '@spartan-ng/helm/sonner';
import { ReloginDialog } from './core/auth/relogin-dialog';
import { SessionRecovery } from './core/auth/session-recovery';
import { Theme } from './core/theme/theme';
import { NavProgress } from './shell/nav-progress';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HlmToaster, ReloginDialog, NavProgress],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-nav-progress />
    <router-outlet />
    @if (recovery.open()) {
      @defer (on immediate) {
        <app-relogin-dialog />
      }
    }
    <hlm-toaster position="top-center" [theme]="theme.mode()" />
  `,
})
export class App {
  protected readonly theme = inject(Theme);
  protected readonly recovery = inject(SessionRecovery);
}

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SystemInfo } from '../core/system/system-info';

/** Backend version from ping: proof that the shell talks to the API. */
@Component({
  selector: 'app-version',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="num" data-testid="app-version">
      @if (ping.hasValue()) {
        {{ 'shell.version' | transloco: { version: ping.value().version } }}
      } @else if (ping.error()) {
        {{ 'shell.apiOffline' | transloco }}
      }
    </span>
  `,
})
export class AppVersion {
  protected readonly ping = inject(SystemInfo).ping;
}

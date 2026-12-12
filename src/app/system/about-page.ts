import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { SystemInfo } from '../core/system/system-info';
import { AppVersion } from '../shell/app-version';

@Component({
  selector: 'app-about-page',
  imports: [TranslocoDirective, AppVersion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t" class="max-w-2xl space-y-6 px-4 py-6 lg:px-8">
      <h1 class="h-display text-4xl lg:text-5xl">{{ t('nav.about') }}</h1>
      <p class="text-muted-foreground">{{ t('about.intro') }}</p>
      <dl class="card grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 p-5 text-sm">
        <dt class="label self-center">{{ t('about.api') }}</dt>
        <dd><app-version /></dd>
        <dt class="label self-center">{{ t('about.web') }}</dt>
        <dd class="num">{{ webVersion }}</dd>
      </dl>
    </section>
  `,
})
export class AboutPage {
  protected readonly webVersion = inject(SystemInfo).webVersion;
}

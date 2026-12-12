import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Auth } from '../core/auth/auth';
import { SystemInfo } from '../core/system/system-info';
import { Feedback } from '../shared/feedback/feedback';
import { AppVersion } from '../shell/app-version';

/** About: versions, the data sources we owe credit to (TMDB's notice is required), feedback. */
@Component({
  selector: 'app-about-page',
  imports: [TranslocoDirective, HlmButtonImports, AppVersion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t" class="max-w-2xl space-y-6 px-4 py-6 lg:px-8">
      <h1 class="h-display text-4xl lg:text-5xl">{{ t('nav.about') }}</h1>
      <p class="text-muted-foreground">{{ t('about.intro') }}</p>

      <div class="card p-5 text-sm" data-testid="about-tmdb">{{ t('about.tmdb') }}</div>

      <div>
        <h2 class="label mb-2">{{ t('about.sources') }}</h2>
        <ul class="space-y-1 text-sm">
          <li>{{ t('about.titles') }}</li>
          <li>{{ t('about.providers') }}</li>
          <li>{{ t('about.tvmaze') }}</li>
          <li>{{ t('about.ratings') }}</li>
          <li>{{ t('about.quotes') }}</li>
        </ul>
      </div>

      @if (auth.loggedIn()) {
        <div class="card flex flex-wrap items-center gap-3 p-4">
          <span class="flex-1 text-sm">{{ t('about.feedback') }}</span>
          <button hlmBtn size="sm" variant="secondary" type="button" (click)="feedback.open()">
            {{ t('about.feedbackButton') }}
          </button>
        </div>
      }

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
  protected readonly auth = inject(Auth);
  protected readonly feedback = inject(Feedback);
}

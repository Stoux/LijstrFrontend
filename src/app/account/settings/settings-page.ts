import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import {
  lucideBell,
  lucideCalendar,
  lucideEyeOff,
  lucideGlobe,
  lucideHeart,
  lucideLayoutGrid,
  lucideLock,
  lucideServer,
  lucideUser,
  lucideUsers,
} from '@ng-icons/lucide';
import { TranslocoDirective, translateObjectSignal } from '@jsverse/transloco';
import { ServersSettings } from '../../integrations/servers-settings';
import { NotificationSettingsSection } from '../../social/settings/notification-settings';
import { SpoilerSettingsSection } from '../../social/settings/spoiler-settings';
import { type PageSection, SectionedPage } from '../../shared/ui/sectioned-page';
import { AccountSettings } from './account-settings';
import { LanguageSettings } from './language-settings';
import { PrivacySettings } from './privacy-settings';

const SECTIONS = [
  ['account', 'lucideUser'],
  ['taal', 'lucideGlobe'],
  ['spoilers', 'lucideEyeOff'],
  ['meldingen', 'lucideBell'],
  ['privacy', 'lucideLock'],
  ['favorieten', 'lucideHeart'],
  ['reviewers', 'lucideUsers'],
  ['dashboard', 'lucideLayoutGrid'],
  ['ical', 'lucideCalendar'],
  ['servers', 'lucideServer'],
] as const;

type SectionTexts = Record<string, { label: string; description: string } | undefined>;

@Component({
  selector: 'app-settings-page',
  imports: [
    TranslocoDirective,
    SectionedPage,
    AccountSettings,
    LanguageSettings,
    PrivacySettings,
    ServersSettings,
    NotificationSettingsSection,
    SpoilerSettingsSection,
  ],
  providers: [
    provideIcons({
      lucideBell,
      lucideCalendar,
      lucideEyeOff,
      lucideGlobe,
      lucideHeart,
      lucideLayoutGrid,
      lucideLock,
      lucideServer,
      lucideUser,
      lucideUsers,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sectioned-page
      *transloco="let t; prefix: 'account.settings'"
      #page
      base="/instellingen"
      [title]="t('title')"
      [sections]="sections()"
      [slug]="section()"
    >
      @switch (page.current().slug) {
        @case ('account') {
          <app-account-settings />
        }
        @case ('taal') {
          <app-language-settings />
        }
        @case ('privacy') {
          <app-privacy-settings />
        }
        @case ('servers') {
          <app-servers-settings />
        }
        @case ('meldingen') {
          <app-notification-settings />
        }
        @case ('spoilers') {
          <app-spoiler-settings />
        }
        @default {
          <div class="card max-w-xl p-5">
            <p class="text-muted-foreground text-sm">{{ t('soon') }}</p>
          </div>
        }
      }
    </app-sectioned-page>
  `,
})
export class SettingsPage {
  /** route param */
  readonly section = input<string>();

  // the scope prefix ("account.") is added by Transloco
  private readonly texts = translateObjectSignal('settings.sections');
  protected readonly sections = computed<PageSection[]>(() => {
    const texts = (this.texts() ?? {}) as SectionTexts;
    return SECTIONS.map(([slug, icon]) => ({
      slug,
      icon,
      label: texts[slug]?.label ?? slug,
      description: texts[slug]?.description ?? '',
    }));
  });
}

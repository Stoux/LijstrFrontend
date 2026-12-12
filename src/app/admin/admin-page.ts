import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeftRight,
  lucideClock,
  lucideLayers,
  lucideLink,
  lucideList,
  lucideMail,
  lucideMessageCircle,
  lucideRefreshCw,
  lucideUsers,
} from '@ng-icons/lucide';
import { TranslocoDirective, translateObjectSignal } from '@jsverse/transloco';
import { type PageSection, SectionedPage } from '../shared/ui/sectioned-page';
import { GroupsSection } from './groups-section';
import { InvitesSection } from './invites-section';
import { UsersSection } from './users-section';

const SECTIONS = [
  ['gebruikers', 'lucideUsers'],
  ['uitnodigingen', 'lucideMail'],
  ['groep', 'lucideLayers'],
  ['quotes', 'lucideMessageCircle'],
  ['niet-gematcht', 'lucideLink'],
  ['titels', 'lucideArrowLeftRight'],
  ['volgorde', 'lucideList'],
  ['jobs', 'lucideRefreshCw'],
  ['audit', 'lucideClock'],
] as const;

type SectionTexts = Record<string, { label: string; description: string } | undefined>;

/** Admin (M1 minimal): users, invites, the group. The other sections fill up in M2 / M9. */
@Component({
  selector: 'app-admin-page',
  imports: [TranslocoDirective, SectionedPage, UsersSection, InvitesSection, GroupsSection],
  providers: [
    provideIcons({
      lucideArrowLeftRight,
      lucideClock,
      lucideLayers,
      lucideLink,
      lucideList,
      lucideMail,
      lucideMessageCircle,
      lucideRefreshCw,
      lucideUsers,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sectioned-page
      *transloco="let t; prefix: 'admin'"
      #page
      base="/admin"
      [title]="t('title')"
      [kicker]="t('kicker')"
      [sections]="sections()"
      [slug]="section()"
    >
      @switch (page.current().slug) {
        @case ('gebruikers') {
          <app-users-section />
        }
        @case ('uitnodigingen') {
          <app-invites-section />
        }
        @case ('groep') {
          <app-groups-section />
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
export class AdminPage {
  /** route param */
  readonly section = input<string>();

  // the scope prefix ("admin.") is added by Transloco
  private readonly texts = translateObjectSignal('sections');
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

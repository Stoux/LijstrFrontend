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
  lucideMessageSquare,
  lucideRefreshCw,
  lucideServer,
  lucideUsers,
} from '@ng-icons/lucide';
import { TranslocoDirective, translateObjectSignal } from '@jsverse/transloco';
import { type PageSection, SectionedPage } from '../shared/ui/sectioned-page';
import { AuditSection } from './audit-section';
import { ConnectionsSection } from './connections-section';
import { FeedbackSection } from './feedback-section';
import { GroupsSection } from './groups-section';
import { InvitesSection } from './invites-section';
import { JobsSection } from './jobs-section';
import { OrderSection } from './order-section';
import { QuotesSection } from './quotes-section';
import { TitlesSection } from './titles-section';
import { UnmatchedSection } from './unmatched-section';
import { UsersSection } from './users-section';

const SECTIONS = [
  ['gebruikers', 'lucideUsers'],
  ['uitnodigingen', 'lucideMail'],
  ['groep', 'lucideLayers'],
  ['quotes', 'lucideMessageCircle'],
  ['niet-gematcht', 'lucideLink'],
  ['titels', 'lucideArrowLeftRight'],
  ['volgorde', 'lucideList'],
  ['koppelingen', 'lucideServer'],
  ['jobs', 'lucideRefreshCw'],
  ['feedback', 'lucideMessageSquare'],
  ['audit', 'lucideClock'],
] as const;

type SectionTexts = Record<string, { label: string; description: string } | undefined>;

/** Admin: every section from the prototype plus connections and feedback (M9). */
@Component({
  selector: 'app-admin-page',
  imports: [
    TranslocoDirective,
    SectionedPage,
    UsersSection,
    InvitesSection,
    GroupsSection,
    QuotesSection,
    UnmatchedSection,
    TitlesSection,
    OrderSection,
    ConnectionsSection,
    JobsSection,
    FeedbackSection,
    AuditSection,
  ],
  providers: [
    provideIcons({
      lucideArrowLeftRight,
      lucideClock,
      lucideLayers,
      lucideLink,
      lucideList,
      lucideMail,
      lucideMessageCircle,
      lucideMessageSquare,
      lucideRefreshCw,
      lucideServer,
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
        @case ('quotes') {
          <app-quotes-section />
        }
        @case ('niet-gematcht') {
          <app-unmatched-section />
        }
        @case ('titels') {
          <app-titles-section />
        }
        @case ('volgorde') {
          <app-order-section />
        }
        @case ('koppelingen') {
          <app-connections-section />
        }
        @case ('jobs') {
          <app-jobs-section />
        }
        @case ('feedback') {
          <app-feedback-section />
        }
        @case ('audit') {
          <app-audit-section />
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

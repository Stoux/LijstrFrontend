import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { PagePlaceholder } from '../shared/ui/page-placeholder';

@Component({
  selector: 'app-integrations-page',
  imports: [TranslocoDirective, PagePlaceholder],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-placeholder
      *transloco="let t; prefix: 'integrations'"
      [title]="t('title')"
      [text]="t('intro')"
    />
  `,
})
export class IntegrationsPage {}

import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { UpNext } from '../series/up-next/up-next';
import { PagePlaceholder } from '../shared/ui/page-placeholder';

@Component({
  selector: 'app-home-page',
  imports: [TranslocoDirective, PagePlaceholder, UpNext],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-up-next class="px-4 pt-6 lg:px-8" />
    <app-page-placeholder
      *transloco="let t; prefix: 'home'"
      [title]="t('title')"
      [text]="t('intro')"
    />
  `,
})
export class HomePage {}

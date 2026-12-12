import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { PagePlaceholder } from './page-placeholder';

/** Placeholder for nav routes no feature owns yet; the route `title` key doubles as heading. */
@Component({
  selector: 'app-route-placeholder-page',
  imports: [PagePlaceholder, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-placeholder [title]="titleKey | transloco" [text]="'shell.soon' | transloco" />
  `,
})
export class RoutePlaceholderPage {
  protected readonly titleKey = String(inject(ActivatedRoute).snapshot.title ?? '');
}

import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Empty page with a title, until the feature lands. */
@Component({
  selector: 'app-page-placeholder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="px-4 py-6 lg:px-8">
      <h1 class="h-display text-4xl lg:text-5xl">{{ title() }}</h1>
      @if (text()) {
        <p class="text-muted-foreground mt-2 max-w-prose">{{ text() }}</p>
      }
    </section>
  `,
})
export class PagePlaceholder {
  readonly title = input.required<string>();
  readonly text = input<string>();
}

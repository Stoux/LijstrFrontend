import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import type { ImportHint } from '../../core/api/models';

/** Sources with their own line; anything else gets the generic "Eerder: …". */
const SOURCES = new Set(['site_2014']);

/**
 * An old-site line for a title you never scored here, too old to lead (Leon, 13 Dec): "In 2014:
 * t/m S3 · ++". Never your answer or progress; the score input starts at its `startScore`.
 */
@Component({
  selector: 'app-import-hint',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline', 'data-testid': 'import-hint' },
  template: `<ng-container *transloco="let t; prefix: 'importHint'"
    >{{ t(source()) }}
    @if (hint().seen === 'no') {
      {{ t('no') }}
    } @else if (hint().progress; as p) {
      {{ t(p, { n: hint().upto, seasons: hint().seasons }) }}
    }
    @if (hint().hint; as h) {
      @if (hint().seen) {
        ·
      }
      {{ h }}
    }
  </ng-container>`,
})
export class ImportHintLine {
  readonly hint = input.required<ImportHint>();
  protected readonly source = computed(() =>
    SOURCES.has(this.hint().source) ? this.hint().source : 'other',
  );
}

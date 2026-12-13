import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { ScoreHint as Hint } from '../../core/api/models';

/** Sources with their own line; anything else gets the generic "Eerder: …". */
const SOURCES = new Set(['site_2014']);

/**
 * An old-site nudge for a title you never scored here: "In 2014: ++". Shown where you give the
 * score (Nog een cijfer, Eén voor één, the log flow); the score input starts at its `startScore`.
 */
@Component({
  selector: 'app-score-hint',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline', 'data-testid': 'score-hint' },
  template: `{{ key() | transloco: { hint: hint().hint } }}`,
})
export class ScoreHint {
  readonly hint = input.required<Hint>();
  protected readonly key = computed(() =>
    SOURCES.has(this.hint().source) ? `scoreHint.${this.hint().source}` : 'scoreHint.other',
  );
}

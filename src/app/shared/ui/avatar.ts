import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Fallback when an API shape has no `initials` (admin users): first letters of two words. */
export function initialsOf(displayName: string): string {
  const words = displayName.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words.at(-1)![0] : (words[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

/**
 * Initials on the person's own colour (`UserRef.color`, set in Account), else one picked from the
 * user id, so a person keeps one colour everywhere.
 */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'inline-grid shrink-0 select-none place-items-center rounded-full leading-none font-bold text-white shadow-[0_0_0_2px_var(--background)]',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[style.font-size.px]': 'fontSize()',
    '[style.letter-spacing]': "initials().length > 2 ? '-0.04em' : null",
    '[style.background]': 'colour()',
    '[attr.title]': 'name() || null',
  },
  template: `{{ initials() }}`,
})
export class Avatar {
  readonly initials = input.required<string>();
  readonly seed = input<number>(0);
  readonly size = input<number>(28);
  readonly name = input<string>();
  /** The colour they picked (`#rrggbb`); absent or empty = the one from `seed`. */
  readonly color = input<string | null | undefined>(null);

  protected readonly fontSize = computed(() =>
    Math.round(this.size() * ([0, 0.42, 0.4, 0.31][this.initials().length] ?? 0.31)),
  );
  protected readonly colour = computed(() => userColor(this.seed(), this.color()));
}

/** A person's colour: their own pick, else derived from the id (the same everywhere). */
export function userColor(id: number, picked?: string | null): string {
  return picked || `oklch(0.6 0.15 ${(id * 47) % 360})`;
}

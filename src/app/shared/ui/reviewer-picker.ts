import {
  ChangeDetectionStrategy,
  Component,
  type OnInit,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import type { UserRef } from '../../core/api/models';
import { Avatar } from './avatar';

/** "N achter" from this many open titles on (calculations: Filled.PICKER_FROM). */
export const BEHIND_FROM = 20;

export interface ReviewerOption {
  user: UserRef;
  /** Open (unanswered) titles, for "N achter"; null when not known. */
  open: number | null;
}

/**
 * Pick the reviewers you see next to yourself in a big list (films and series share the set).
 * Edits stay local; "Klaar" emits the picked ids once, so the page does one PUT.
 * Render it inside an `@if`: it opens on creation and emits `closed` either way.
 */
@Component({
  selector: 'app-reviewer-picker',
  imports: [TranslocoDirective, HlmButtonImports, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div
      *transloco="let t; prefix: 'picker'"
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center"
    >
      <div
        class="bg-surface max-h-[85dvh] w-full overflow-y-auto rounded-t-card border p-5 sm:max-w-md sm:rounded-card"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="t('title')"
        data-testid="reviewer-picker"
      >
        <div class="flex items-center justify-between">
          <h2 class="h-display text-2xl">{{ t('title') }}</h2>
          <div class="flex gap-3 text-xs">
            <button type="button" class="link" (click)="all()">{{ t('all') }}</button>
            <button type="button" class="link" (click)="picked.set([])">{{ t('none') }}</button>
          </div>
        </div>
        <p class="text-muted-foreground mt-1 text-sm">{{ t('text') }}</p>
        <ul class="mt-3 divide-y">
          @for (o of options(); track o.user.id) {
            <li>
              <label class="flex items-center gap-3 py-2 text-sm">
                <input
                  type="checkbox"
                  [checked]="picked().includes(o.user.id)"
                  (change)="toggle(o.user.id)"
                />
                <app-avatar
                  [initials]="o.user.initials"
                  [seed]="o.user.id"
                  [color]="o.user.color"
                  [size]="22"
                />
                <span class="flex-1">{{ o.user.displayName }}</span>
                @if (o.open !== null && o.open >= behindFrom) {
                  <span class="text-muted-foreground text-xs">{{
                    t('behind', { n: o.open })
                  }}</span>
                }
              </label>
            </li>
          }
        </ul>
        <button hlmBtn type="button" class="mt-4 w-full" (click)="done()">{{ t('done') }}</button>
      </div>
    </div>
  `,
})
export class ReviewerPicker implements OnInit {
  readonly options = input.required<readonly ReviewerOption[]>();
  /** Who's picked now. */
  readonly selected = input.required<readonly number[]>();
  /** The new pick, only when it changed. */
  readonly save = output<number[]>();
  readonly closed = output();

  protected readonly behindFrom = BEHIND_FROM;
  protected readonly picked = signal<number[]>([]);

  ngOnInit(): void {
    this.picked.set([...this.selected()]);
  }

  protected toggle(userId: number): void {
    this.picked.update((ids) =>
      ids.includes(userId) ? ids.filter((id) => id !== userId) : [...ids, userId],
    );
  }

  protected all(): void {
    this.picked.set(this.options().map((o) => o.user.id));
  }

  protected done(): void {
    const before = [...this.selected()].sort((a, b) => a - b).join();
    const after = [...this.picked()].sort((a, b) => a - b).join();
    if (before !== after) {
      this.save.emit(this.picked());
    }
    this.closed.emit();
  }
}

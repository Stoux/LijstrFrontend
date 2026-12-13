import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  numberAttribute,
} from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { CurrentGroup } from '../../core/auth/current-group';
import type { ShowDetail } from '../data/series-models';
import { ShowStore } from '../data/show-store';
import { ShowPage } from './show-page';

/**
 * A show opened from the series list: an overlay with its own URL on top of the list, like a
 * film (OPEN-QUESTIONS §38). Closing goes back, so the list is where you left it.
 */
@Component({
  selector: 'app-show-overlay',
  imports: [NgIcon, TranslocoDirective, ShowPage],
  providers: [provideIcons({ lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    <div
      *transloco="let t; prefix: 'series.show'"
      class="fixed inset-0 z-50 flex justify-end"
      data-testid="show-overlay"
    >
      <button
        type="button"
        tabindex="-1"
        class="absolute inset-0 cursor-default bg-black/60"
        [attr.aria-label]="t('close')"
        (click)="close()"
      ></button>
      <div
        class="bg-background relative h-full w-full overflow-y-auto overscroll-contain lg:max-w-5xl lg:border-l"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="record()?.title ?? ''"
      >
        <div class="sticky top-0 z-30 flex justify-end p-3">
          <button
            type="button"
            class="bg-background/80 grid size-9 place-items-center rounded-full border backdrop-blur"
            [attr.aria-label]="t('close')"
            (click)="close()"
          >
            <ng-icon name="lucideX" size="16" />
          </button>
        </div>
        <div class="-mt-15">
          <app-show-page [id]="id()" [preloaded]="preloaded()" />
        </div>
      </div>
    </div>
  `,
})
export class ShowOverlay {
  readonly id = input.required({ transform: numberAttribute });
  /** From the route (core/preload.ts). */
  readonly preloaded = input<ShowDetail>();

  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly store = inject(ShowStore);
  private readonly group = inject(CurrentGroup);
  protected readonly record = computed(() => this.store.recordById(this.id()));

  constructor() {
    // the list underneath keeps its scroll position; only the overlay scrolls
    const body = document.body.style;
    const previous = body.overflow;
    body.overflow = 'hidden';
    inject(DestroyRef).onDestroy(() => (body.overflow = previous));
  }

  protected close(): void {
    if (this.router.lastSuccessfulNavigation()?.previousNavigation) {
      this.location.back();
    } else {
      void this.router.navigate([`${this.group.base()}/series`]);
    }
  }
}

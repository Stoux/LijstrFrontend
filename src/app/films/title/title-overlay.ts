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
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideExternalLink, lucideX } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import type { TitleDetail } from '../../core/api/models';
import { CurrentGroup } from '../../core/auth/current-group';
import { FilmStore } from '../data/film-store';
import { TitlePage } from './title-page';

/**
 * A title opened from the films list: an overlay with its own URL on top of the list (first hop,
 * OPEN-QUESTIONS §38). Closing goes back, so the list is where you left it; links inside go to
 * full pages.
 */
@Component({
  selector: 'app-title-overlay',
  imports: [RouterLink, NgIcon, TranslocoDirective, TitlePage],
  providers: [provideIcons({ lucideX, lucideExternalLink })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    <div
      *transloco="let t; prefix: 'films.detail'"
      class="fixed inset-0 z-50 flex justify-end"
      data-testid="title-overlay"
    >
      <!-- the dimmed list beside the panel closes it; keyboard users have Escape and the X -->
      <button
        type="button"
        tabindex="-1"
        class="absolute inset-0 cursor-default bg-black/60"
        [attr.aria-label]="t('close')"
        (click)="close()"
      ></button>
      <!-- sticky bits inside stick to the panel: below the buttons on mobile, at the top on desktop -->
      <div
        class="bg-background relative h-full w-full overflow-y-auto overscroll-contain [--stk:3.75rem] lg:max-w-5xl lg:border-l lg:[--stk:0px]"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="record()?.title ?? ''"
      >
        <div class="sticky top-0 z-30 flex h-0 justify-end gap-2 overflow-visible p-3">
          @if (!group.isPublic) {
            <a
              [routerLink]="['/film', id()]"
              class="bg-background/80 text-muted-foreground grid size-9 place-items-center rounded-full border backdrop-blur"
              [attr.aria-label]="t('openPage')"
              [attr.title]="t('openPage')"
            >
              <ng-icon name="lucideExternalLink" size="15" />
            </a>
          }
          <button
            type="button"
            class="bg-background/80 grid size-9 place-items-center rounded-full border backdrop-blur"
            [attr.aria-label]="t('close')"
            (click)="close()"
          >
            <ng-icon name="lucideX" size="16" />
          </button>
        </div>
        <app-title-page [id]="id()" [preloaded]="preloaded()" [overlay]="true" />
      </div>
    </div>
  `,
})
export class TitleOverlay {
  readonly id = input.required({ transform: numberAttribute });
  /** From the route (core/preload.ts). */
  readonly preloaded = input<TitleDetail>();

  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly store = inject(FilmStore);
  protected readonly group = inject(CurrentGroup);
  protected readonly record = computed(() => this.store.recordById(this.id()));

  constructor() {
    // the list underneath keeps its scroll position; only the overlay scrolls
    const body = document.body.style;
    const previous = body.overflow;
    body.overflow = 'hidden';
    inject(DestroyRef).onDestroy(() => (body.overflow = previous));
  }

  protected close(): void {
    // opened from the list: back is the list at the same spot; a direct link: go to the list
    if (this.router.lastSuccessfulNavigation()?.previousNavigation) {
      this.location.back();
    } else {
      void this.router.navigate([`${this.group.base()}/films`]);
    }
  }
}

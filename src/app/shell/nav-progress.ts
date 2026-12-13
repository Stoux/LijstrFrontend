import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
} from '@angular/router';

/** A quick click shows nothing; only a navigation that's still waiting after this gets the bar. */
const SHOW_AFTER_MS = 120;

/**
 * The thin bar at the top while a navigation holds the old page for the new one's data
 * (core/preload.ts).
 */
@Component({
  selector: 'app-nav-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state() !== 'idle') {
      <div
        class="bg-primary pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 origin-left"
        [class.nav-progress-run]="state() === 'running'"
        [class.nav-progress-done]="state() === 'done'"
        role="progressbar"
        aria-hidden="true"
        data-testid="nav-progress"
      ></div>
    }
  `,
  styles: `
    .nav-progress-run {
      animation: nav-progress 8s cubic-bezier(0.1, 0.7, 0.2, 1) forwards;
    }
    .nav-progress-done {
      transform: scaleX(1);
      opacity: 0;
      transition:
        transform 150ms ease-out,
        opacity 250ms ease-in 150ms;
    }
    @keyframes nav-progress {
      from {
        transform: scaleX(0.05);
      }
      to {
        transform: scaleX(0.9);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .nav-progress-run {
        animation: none;
        transform: scaleX(0.6);
      }
    }
  `,
})
export class NavProgress {
  protected readonly state = signal<'idle' | 'running' | 'done'>('idle');
  private show?: ReturnType<typeof setTimeout>;
  private hide?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clear());
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((e) => {
        if (e instanceof NavigationStart) {
          this.clear();
          this.show = setTimeout(() => this.state.set('running'), SHOW_AFTER_MS);
        } else if (
          e instanceof NavigationEnd ||
          e instanceof NavigationCancel ||
          e instanceof NavigationError
        ) {
          clearTimeout(this.show);
          if (this.state() === 'running') {
            this.state.set('done');
            this.hide = setTimeout(() => this.state.set('idle'), 400);
          }
        }
      });
  }

  private clear(): void {
    clearTimeout(this.show);
    clearTimeout(this.hide);
    this.state.set('idle');
  }
}

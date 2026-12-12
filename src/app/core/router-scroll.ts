import { Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  type ActivatedRouteSnapshot,
  NavigationEnd,
  NavigationStart,
  Router,
} from '@angular/router';

function deepest(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  return route.firstChild ? deepest(route.firstChild) : route;
}

const pathOf = (url: string) => url.split(/[?#]/)[0];

/**
 * New pages start at the top. Not on back/forward (the browser and the big lists restore those
 * themselves), not when only the query changes (filters, layout), and not into a route with
 * `data.keepScroll` (a title overlay on top of the list).
 */
@Injectable({ providedIn: 'root' })
export class ScrollOnNavigate {
  private readonly router = inject(Router);
  private trigger: NavigationStart['navigationTrigger'] = 'imperative';
  private previousPath = pathOf(this.router.url);

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.trigger = event.navigationTrigger;
      } else if (event instanceof NavigationEnd) {
        const path = pathOf(event.urlAfterRedirects);
        const keep =
          this.trigger === 'popstate' ||
          path === this.previousPath ||
          deepest(this.router.routerState.snapshot.root).data['keepScroll'] === true;
        this.previousPath = path;
        if (!keep) {
          window.scrollTo(0, 0);
        }
      }
    });
  }
}

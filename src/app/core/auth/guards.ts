import { inject } from '@angular/core';
import { type CanActivateFn, type CanMatchFn, RedirectCommand, Router } from '@angular/router';
import { Auth, type Permission } from './auth';

export const FORBIDDEN_PATH = '/geen-toegang';

/** Only internal paths, so `?terug=` can't send anyone off-site. */
export function safeReturnUrl(value: string | null | undefined): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

export const loggedIn: CanMatchFn = () => inject(Auth).loggedIn();

export const requireLogin: CanActivateFn = (_route, state) =>
  inject(Auth).loggedIn() ||
  inject(Router).createUrlTree(['/login'], { queryParams: { terug: state.url } });

export const guestOnly: CanActivateFn = () =>
  !inject(Auth).loggedIn() || inject(Router).createUrlTree(['/']);

/** Shows the no-access page in place (naming what's off), the URL stays. */
export function requirePermission(permission: Permission): CanActivateFn {
  return () =>
    inject(Auth).can(permission) ||
    new RedirectCommand(inject(Router).parseUrl(`${FORBIDDEN_PATH}?wat=${permission}`), {
      skipLocationChange: true,
    });
}

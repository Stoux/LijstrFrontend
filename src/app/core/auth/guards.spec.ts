import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  RedirectCommand,
  Router,
  type RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { Auth, type Permission } from './auth';
import { guestOnly, loggedIn, requireLogin, requirePermission, safeReturnUrl } from './guards';

describe('guards', () => {
  const isLoggedIn = signal(false);
  const permissions = signal<Permission[]>([]);
  const route = {} as ActivatedRouteSnapshot;
  const state = (url: string) => ({ url }) as RouterStateSnapshot;

  beforeEach(() => {
    isLoggedIn.set(false);
    permissions.set([]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: Auth,
          useValue: { loggedIn: isLoggedIn, can: (p: Permission) => permissions().includes(p) },
        },
      ],
    });
  });

  const run = <T>(fn: () => T): T => TestBed.runInInjectionContext(fn);
  const serialize = (tree: unknown) => TestBed.inject(Router).serializeUrl(tree as UrlTree);

  it('matches the app only when logged in', () => {
    const match = () => run(() => loggedIn({}, [], {} as Parameters<typeof loggedIn>[2]));
    expect(match()).toBe(false);
    isLoggedIn.set(true);
    expect(match()).toBe(true);
  });

  it('sends visitors to login with the way back', () => {
    const result = run(() => requireLogin(route, state('/films?sort=new')));

    expect(serialize(result)).toBe('/login?terug=%2Ffilms%3Fsort%3Dnew');
  });

  it('keeps logged-in users away from the login page', () => {
    expect(run(() => guestOnly(route, state('/login')))).toBe(true);
    isLoggedIn.set(true);
    expect(serialize(run(() => guestOnly(route, state('/login'))))).toBe('/');
  });

  it('shows the no-access page in place without the permission', () => {
    const result = run(() => requirePermission('admin')(route, state('/admin')));

    expect(result).toBeInstanceOf(RedirectCommand);
    const command = result as RedirectCommand;
    expect(serialize(command.redirectTo)).toBe('/geen-toegang?wat=admin');
    expect(command.navigationBehaviorOptions?.skipLocationChange).toBe(true);

    permissions.set(['admin']);
    expect(run(() => requirePermission('admin')(route, state('/admin')))).toBe(true);
  });

  it('only returns to internal paths', () => {
    expect(safeReturnUrl('/films')).toBe('/films');
    expect(safeReturnUrl('//evil.example')).toBe('/');
    expect(safeReturnUrl('https://evil.example')).toBe('/');
    expect(safeReturnUrl(undefined)).toBe('/');
  });
});

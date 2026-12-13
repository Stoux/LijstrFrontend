import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { translocoTesting } from '../../../testing/transloco';
import { provideApiConfiguration } from '../api/api-configuration';
import type { Me } from '../api/models';
import { NO_SESSION_RECOVERY } from '../http/api-context';
import { Language } from '../i18n/i18n';
import { Auth } from './auth';

export const ME: Me = {
  id: 7,
  username: 'sam',
  displayName: 'Sam Dekker',
  initials: 'SD',
  email: 'sam@voorbeeld.nl',
  uiLang: 'nl',
  profilePublic: true,
  permissions: ['movies', 'shows'],
  groups: [{ id: 1, slug: 'de-lijstr-og', name: 'De Lijstr OG' }],
  hasPassword: true,
  passkeyCount: 0,
  onboarding: 'done',
  memberSince: '2015-04-01T00:00:00Z',
};

describe('Auth', () => {
  let auth: Auth;
  let backend: HttpTestingController;
  const language = { current: vi.fn(() => 'nl'), set: vi.fn() };

  beforeEach(() => {
    language.set.mockReset();
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
        { provide: Language, useValue: language },
      ],
    });
    auth = TestBed.inject(Auth);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function settle(): Promise<void> {
    for (let i = 0; i < 5; i++) {
      await Promise.resolve();
    }
  }

  it('loads the user and checks permissions, not roles', async () => {
    const loading = auth.load();
    await settle();
    const req = backend.expectOne('/api/v1/me');
    expect(req.request.context.get(NO_SESSION_RECOVERY)).toBe(true);
    req.flush(ME);
    await loading;

    expect(auth.loggedIn()).toBe(true);
    expect(auth.can('movies')).toBe(true);
    expect(auth.can('admin')).toBe(false);
  });

  it('treats 401 on load as an anonymous visitor', async () => {
    const loading = auth.load();
    await settle();
    backend.expectOne('/api/v1/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    await loading;

    expect(auth.me()).toBeNull();
    expect(auth.can('movies')).toBe(false);
  });

  it('lets other failures on load through', async () => {
    const loading = auth.load();
    await settle();
    backend.expectOne('/api/v1/me').flush(null, { status: 503, statusText: 'Down' });

    await expect(loading).rejects.toMatchObject({ status: 503 });
  });

  it('logs in, switching to the account language', async () => {
    const login = auth.login({ login: 'sam', password: 'hunter22', rememberMe: true });
    await settle();
    const req = backend.expectOne('/api/v1/auth/login');
    expect(req.request.body).toEqual({ login: 'sam', password: 'hunter22', rememberMe: true });
    req.flush({ ...ME, uiLang: 'en' });
    await login;

    expect(auth.me()?.username).toBe('sam');
    expect(language.set).toHaveBeenCalledWith('en');
  });

  it('forgets the user on logout, even when the call fails', async () => {
    auth.set(ME);
    const logout = auth.logout();
    await settle();
    backend.expectOne('/api/v1/auth/logout').flush(null, { status: 401, statusText: 'Gone' });

    await expect(logout).rejects.toBeTruthy();
    expect(auth.loggedIn()).toBe(false);
  });

  it('remembers a language switch on the account', async () => {
    auth.set(ME);
    const switching = auth.setLanguage('en');
    await settle();
    const req = backend.expectOne('/api/v1/me');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ uiLang: 'en' });
    req.flush({ ...ME, uiLang: 'en' });
    await switching;

    expect(language.set).toHaveBeenCalledWith('en');
  });

  it('switches language locally only for visitors', async () => {
    await auth.setLanguage('en');

    expect(language.set).toHaveBeenCalledWith('en');
    backend.expectNone('/api/v1/me');
  });
});

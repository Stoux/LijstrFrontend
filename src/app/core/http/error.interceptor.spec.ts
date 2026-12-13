import {
  HttpClient,
  HttpXsrfTokenExtractor,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { MockInstance } from 'vitest';
import { translocoTesting } from '../../../testing/transloco';
import { Auth } from '../auth/auth';
import { FORBIDDEN_PATH } from '../auth/guards';
import { SessionAbandoned, SessionRecovery } from '../auth/session-recovery';
import { ErrorReporter } from '../errors/error-reporting';
import { Notifier } from '../notify/notifier';
import { apiContext } from './api-context';
import { errorInterceptor } from './error.interceptor';

const problem = (status: number, errorCode: string, extra: object = {}) => ({
  type: `https://lijstr.nl/errors/${errorCode}`,
  title: 'English fallback',
  status,
  errorCode,
  ...extra,
});

const GENERIC = 'Er ging iets mis aan onze kant. Het is gelogd en we kijken ernaar.';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let recovery: SessionRecovery;
  let navigateByUrl: MockInstance<Router['navigateByUrl']>;
  let navigate: MockInstance<Router['navigate']>;
  const loggedIn = signal(false);
  const notifier = { error: vi.fn() };
  const reporter = { report: vi.fn() };

  beforeEach(() => {
    notifier.error.mockReset();
    reporter.report.mockReset();
    loggedIn.set(false);
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: Notifier, useValue: notifier },
        { provide: ErrorReporter, useValue: reporter },
        { provide: Auth, useValue: { loggedIn } },
        { provide: HttpXsrfTokenExtractor, useValue: { getToken: () => 'fresh-token' } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    recovery = TestBed.inject(SessionRecovery);
    const router = TestBed.inject(Router);
    navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => backend.verify());

  function flush(url: string, status: number, body: object | string): void {
    backend.expectOne(url).flush(body, {
      status,
      statusText: 'Error',
      headers: { 'Content-Type': 'application/problem+json' },
    });
  }

  function respond(url: string, status: number, body: object | string): Promise<unknown> {
    const result = firstValueFrom(http.get(url)).catch((error: unknown) => error);
    flush(url, status, body);
    return result;
  }

  it('opens the merged-into title on 410 title_merged, without a toast', async () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/film/12/loggen?van=lijst');
    await respond('/api/v1/titles/12', 410, problem(410, 'title_merged', { redirect: 34 }));

    expect(navigateByUrl).toHaveBeenCalledWith('/film/34/loggen?van=lijst', { replaceUrl: true });
    expect(notifier.error).not.toHaveBeenCalled();
    expect(reporter.report).not.toHaveBeenCalled();
  });

  it('leaves the page alone when a merged title is not what it shows', async () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/films/120');
    await respond('/api/v1/shows/12', 410, problem(410, 'title_merged', { redirect: 34 }));

    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('toasts the translated errorCode and reports to Sentry', async () => {
    const error = await respond('/api/v1/ping', 500, problem(500, 'internal_error'));

    expect(notifier.error).toHaveBeenCalledWith(GENERIC);
    expect(reporter.report).toHaveBeenCalledWith(
      error,
      expect.objectContaining({ url: '/api/v1/ping' }),
    );
  });

  it('falls back to the generic message for an unknown errorCode', async () => {
    await respond('/api/v1/ping', 409, problem(409, 'something_new'));

    expect(notifier.error).toHaveBeenCalledWith(GENERIC);
  });

  it('treats a non-problem 5xx as internal_error', async () => {
    await respond('/api/v1/ping', 502, '<html>Bad Gateway</html>');

    expect(notifier.error).toHaveBeenCalledWith(GENERIC);
  });

  it('leaves codes the caller shows inline alone', async () => {
    const result = firstValueFrom(
      http.post('/api/v1/auth/login', {}, { context: apiContext({ inline: ['rate_limited'] }) }),
    ).catch((error: unknown) => error);
    flush('/api/v1/auth/login', 429, problem(429, 'rate_limited'));

    expect(await result).toMatchObject({ status: 429 });
    expect(notifier.error).not.toHaveBeenCalled();
    expect(reporter.report).not.toHaveBeenCalled();
  });

  it('sends an anonymous 401 to the login page, coming back here after', async () => {
    await respond('/api/v1/me/passkeys', 401, problem(401, 'unauthorized'));

    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { terug: '/' } });
    expect(notifier.error).not.toHaveBeenCalled();
  });

  it('passes a 401 through untouched when the call opted out of recovery', async () => {
    loggedIn.set(true);
    const result = firstValueFrom(
      http.get('/api/v1/me', { context: apiContext({ noRecovery: true }) }),
    ).catch((error: unknown) => error);
    flush('/api/v1/me', 401, problem(401, 'unauthorized'));

    expect(await result).toMatchObject({ status: 401 });
    expect(recovery.open()).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('opens the re-login dialog on a mid-session 401 and retries with a fresh XSRF token', async () => {
    loggedIn.set(true);
    const result = firstValueFrom(http.post('/api/v1/me/password', { a: 1 }));
    flush('/api/v1/me/password', 401, problem(401, 'unauthorized'));
    await Promise.resolve();

    expect(recovery.open()).toBe(true);
    recovery.recovered();
    await Promise.resolve();

    const retry = backend.expectOne('/api/v1/me/password');
    expect(retry.request.headers.get('X-XSRF-TOKEN')).toBe('fresh-token');
    expect(retry.request.body).toEqual({ a: 1 });
    retry.flush({ ok: true });

    expect(await result).toEqual({ ok: true });
    expect(recovery.open()).toBe(false);
    expect(notifier.error).not.toHaveBeenCalled();
  });

  it('shares one dialog between calls and fails them all when the user logs out instead', async () => {
    loggedIn.set(true);
    const first = firstValueFrom(http.get('/api/v1/a')).catch((error: unknown) => error);
    const second = firstValueFrom(http.get('/api/v1/b')).catch((error: unknown) => error);
    flush('/api/v1/a', 401, problem(401, 'unauthorized'));
    flush('/api/v1/b', 401, problem(401, 'unauthorized'));
    await Promise.resolve();

    recovery.abandon();

    expect(await first).toBeInstanceOf(SessionAbandoned);
    expect(await second).toBeInstanceOf(SessionAbandoned);
  });

  it('shows the 403 page in place', async () => {
    await respond('/api/v1/ping', 403, problem(403, 'forbidden'));

    expect(navigateByUrl).toHaveBeenCalledWith(FORBIDDEN_PATH, { skipLocationChange: true });
    expect(notifier.error).not.toHaveBeenCalled();
  });

  it('leaves validation errors to the form and still rethrows them', async () => {
    const body = problem(400, 'validation_failed', {
      fieldErrors: [{ field: 'username', code: 'too_short', message: 'Too short' }],
    });
    const error = await respond('/api/v1/users', 400, body);

    expect(notifier.error).not.toHaveBeenCalled();
    expect(reporter.report).not.toHaveBeenCalled();
    expect(error).toMatchObject({ status: 400, error: body });
  });

  it('toasts a network failure without reporting it', async () => {
    const result = firstValueFrom(http.get('/api/v1/ping')).catch((error: unknown) => error);
    backend.expectOne('/api/v1/ping').error(new ProgressEvent('error'), { status: 0 });
    await result;

    expect(notifier.error).toHaveBeenCalledWith('Geen verbinding met Lijstr. Check je internet.');
    expect(reporter.report).not.toHaveBeenCalled();
  });

  it('ignores requests outside /api', async () => {
    await respond('/i18n/nl.json', 500, 'nope');

    expect(notifier.error).not.toHaveBeenCalled();
    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});

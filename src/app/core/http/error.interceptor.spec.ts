import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { MockInstance } from 'vitest';
import { translocoTesting } from '../../../testing/transloco';
import { ErrorReporter } from '../errors/error-reporting';
import { Notifier } from '../notify/notifier';
import { FORBIDDEN_PATH, SESSION_EXPIRED_PATH, errorInterceptor } from './error.interceptor';

const problem = (status: number, errorCode: string, extra: object = {}) => ({
  type: `https://lijstr.nl/errors/${errorCode}`,
  title: 'English fallback',
  status,
  errorCode,
  ...extra,
});

describe('errorInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let navigate: MockInstance<Router['navigateByUrl']>;
  const notifier = { error: vi.fn() };
  const reporter = { report: vi.fn() };

  beforeEach(() => {
    notifier.error.mockReset();
    reporter.report.mockReset();
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: Notifier, useValue: notifier },
        { provide: ErrorReporter, useValue: reporter },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => backend.verify());

  function respond(url: string, status: number, body: object | string): Promise<unknown> {
    const result = firstValueFrom(http.get(url)).catch((error: unknown) => error);
    backend.expectOne(url).flush(body, {
      status,
      statusText: 'Error',
      headers: { 'Content-Type': 'application/problem+json' },
    });
    return result;
  }

  it('toasts the translated errorCode and reports to Sentry', async () => {
    const error = await respond('/api/v1/ping', 500, problem(500, 'internal_error'));

    expect(notifier.error).toHaveBeenCalledWith(
      'Er ging iets mis aan onze kant. Het is gelogd en we kijken ernaar.',
    );
    expect(reporter.report).toHaveBeenCalledWith(
      error,
      expect.objectContaining({ url: '/api/v1/ping' }),
    );
  });

  it('falls back to the generic message for an unknown errorCode', async () => {
    await respond('/api/v1/ping', 409, problem(409, 'something_new'));

    expect(notifier.error).toHaveBeenCalledWith(
      'Er ging iets mis aan onze kant. Het is gelogd en we kijken ernaar.',
    );
  });

  it('treats a non-problem 5xx as internal_error', async () => {
    await respond('/api/v1/ping', 502, '<html>Bad Gateway</html>');

    expect(notifier.error).toHaveBeenCalledWith(
      'Er ging iets mis aan onze kant. Het is gelogd en we kijken ernaar.',
    );
  });

  it('sends a 401 to the session expired page without a toast', async () => {
    await respond('/api/v1/ping', 401, problem(401, 'unauthorized'));

    expect(navigate).toHaveBeenCalledWith(SESSION_EXPIRED_PATH);
    expect(notifier.error).not.toHaveBeenCalled();
  });

  it('shows the 403 page in place', async () => {
    await respond('/api/v1/ping', 403, problem(403, 'forbidden'));

    expect(navigate).toHaveBeenCalledWith(FORBIDDEN_PATH, { skipLocationChange: true });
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
    expect(navigate).not.toHaveBeenCalled();
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { translocoTesting } from '../../testing/transloco';
import { provideApiConfiguration } from '../core/api/api-configuration';
import { AppVersion } from './app-version';

describe('AppVersion', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('')],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function render(respond: (backend: HttpTestingController) => void): Promise<string> {
    const fixture = TestBed.createComponent(AppVersion);
    TestBed.tick();
    await Promise.resolve();
    respond(backend);
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).textContent?.trim() ?? '';
  }

  it('shows the backend version from ping', async () => {
    const text = await render((b) =>
      b
        .expectOne('/api/v1/ping')
        .flush({ app: 'lijstr', version: '3.0.0-SNAPSHOT', time: '2026-12-12T10:00:00Z' }),
    );

    expect(text).toBe('v3.0.0-SNAPSHOT');
  });

  it('says the API is unreachable when ping fails', async () => {
    const text = await render((b) =>
      b.expectOne('/api/v1/ping').flush(null, { status: 503, statusText: 'Unavailable' }),
    );

    expect(text).toBe('API onbereikbaar');
  });
});

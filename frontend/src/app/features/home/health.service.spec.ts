import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ErrorStore } from '../../core/errors/error-store';
import { SKIP_GLOBAL_ERROR } from '../../core/http/http-context-tokens';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { HealthService, HealthState } from './health.service';

describe('HealthService', () => {
  let backend: HttpTestingController;
  let state: Signal<HealthState>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        // The real interceptor, because it changes the type of error the service receives.
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(HealthService);
    state = TestBed.runInInjectionContext(() => service.checkHealth());
    TestBed.tick();
  });

  afterEach(() => backend.verify());

  const settle = () => TestBed.inject(ApplicationRef).whenStable();
  const report = (status: string) => ({ status, entries: { database: { status } } });

  it('calls GET /health and opts out of the global error display', () => {
    const request = backend.expectOne('/health');

    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_GLOBAL_ERROR)).toBe(true);
    request.flush(report('Healthy'));
  });

  it('is loading until the response arrives', () => {
    expect(state()).toBe('loading');

    backend.expectOne('/health').flush(report('Healthy'));
  });

  it('maps a 200 Healthy report to healthy', async () => {
    backend.expectOne('/health').flush(report('Healthy'));
    await settle();

    expect(state()).toBe('healthy');
  });

  it('maps a 503 to unhealthy without raising a global error', async () => {
    backend.expectOne('/health').flush(report('Unhealthy'), { status: 503, statusText: 'Unavailable' });
    await settle();

    expect(state()).toBe('unhealthy');
    expect(TestBed.inject(ErrorStore).error()).toBeNull();
  });

  it('maps a network failure to unreachable', async () => {
    backend.expectOne('/health').error(new ProgressEvent('error'));
    await settle();

    expect(state()).toBe('unreachable');
  });

  // A proxy or gateway in front of a stopped API answers with its own error status.
  it.each([500, 502, 504])('maps a gateway %i to unreachable', async (status) => {
    backend.expectOne('/health').flush('', { status, statusText: 'Error' });
    await settle();

    expect(state()).toBe('unreachable');
  });

  it('maps a 200 that is not a health report to unreachable', async () => {
    backend.expectOne('/health').flush({ unexpected: true });
    await settle();

    expect(state()).toBe('unreachable');
  });
});

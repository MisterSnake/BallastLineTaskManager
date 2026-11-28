import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { AuthStore } from '../../core/auth/auth-store';
import { ErrorStore } from '../../core/errors/error-store';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { StatusComponent } from './status.component';

describe('StatusComponent', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
        provideRouter(routes),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function createView(): Promise<ComponentFixture<StatusComponent>> {
    const fixture = TestBed.createComponent(StatusComponent);
    fixture.detectChanges();
    TestBed.tick();
    return fixture;
  }

  function textOf(fixture: ComponentFixture<StatusComponent>, selector: string): string | undefined {
    return (fixture.nativeElement as HTMLElement).querySelector(selector)?.textContent?.trim();
  }

  const report = (status: string) => ({ status, entries: { database: { status } } });

  it('shows a loading indicator while waiting for the health response', async () => {
    const fixture = await createView();

    expect(textOf(fixture, '[role="status"] .health__loading')).toContain('Checking');
    expect(textOf(fixture, '.health__list')).toBeUndefined();

    backend.expectOne('/health').flush(report('Healthy'));
  });

  it('shows that the backend and database are available when healthy', async () => {
    const fixture = await createView();

    backend.expectOne('/health').flush(report('Healthy'));
    await fixture.whenStable();

    expect(textOf(fixture, '[data-testid="backend"]')).toBe('Available');
    expect(textOf(fixture, '[data-testid="database"]')).toBe('Available');
    expect(textOf(fixture, '.health__loading')).toBeUndefined();
  });

  it('shows that the database is unavailable on a 503', async () => {
    const fixture = await createView();

    backend.expectOne('/health').flush(report('Unhealthy'), { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();

    expect(textOf(fixture, '[data-testid="backend"]')).toBe('Available');
    expect(textOf(fixture, '[data-testid="database"]')).toBe('Unavailable');
    expect(TestBed.inject(ErrorStore).error()).toBeNull();
  });

  it('shows that the backend is unreachable on a network error', async () => {
    const fixture = await createView();

    backend.expectOne('/health').error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect(textOf(fixture, '[data-testid="backend"]')).toBe('Unreachable');
    expect(textOf(fixture, '[data-testid="database"]')).toBe('Unknown');
    expect(TestBed.inject(ErrorStore).error()).toBeNull();
  });

  it('is shown to a signed-in user who opens /status', async () => {
    TestBed.inject(AuthStore).start({
      accessToken: 'token',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      user: { id: 'user-1', displayName: 'Ana' },
    });
    const harness = await RouterTestingHarness.create();

    const component = await harness.navigateByUrl('/status', StatusComponent);
    TestBed.tick();

    expect(component).toBeInstanceOf(StatusComponent);
    backend.expectOne('/health').flush(report('Healthy'));
  });
});

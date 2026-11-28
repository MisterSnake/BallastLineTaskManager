import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from '../../app.component';
import { ErrorBannerComponent } from './error-banner.component';
import { ErrorStore } from './error-store';

describe('ErrorBannerComponent', () => {
  let fixture: ComponentFixture<ErrorBannerComponent>;
  let element: HTMLElement;
  let store: ErrorStore;

  beforeEach(async () => {
    fixture = TestBed.createComponent(ErrorBannerComponent);
    element = fixture.nativeElement as HTMLElement;
    store = TestBed.inject(ErrorStore);
    await fixture.whenStable();
  });

  const alert = () => element.querySelector('[role="alert"]');

  it('shows nothing when there is no error', () => {
    expect(alert()).toBeNull();
    expect(element.textContent?.trim()).toBe('');
  });

  it('shows the title, detail and trace id in an alert', async () => {
    store.report({ status: 500, title: 'Server failed', detail: 'Try later.', traceId: '00-abc-00' });
    await fixture.whenStable();

    expect(alert()?.textContent).toContain('Server failed');
    expect(alert()?.textContent).toContain('Try later.');
    expect(alert()?.textContent).toContain('00-abc-00');
  });

  it('omits the detail and trace id when the error has none', async () => {
    store.report({ status: 0, title: 'The server is unreachable.' });
    await fixture.whenStable();

    expect(alert()?.querySelector('.error-banner__detail')).toBeNull();
    expect(alert()?.querySelector('.error-banner__trace')).toBeNull();
  });

  it('clears the error when the user dismisses it', async () => {
    store.report({ status: 500, title: 'Server failed' });
    await fixture.whenStable();

    element.querySelector<HTMLButtonElement>('button')!.click();
    await fixture.whenStable();

    expect(store.error()).toBeNull();
    expect(alert()).toBeNull();
  });
});

describe('application shell', () => {
  it('shows the shared error display', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(AppComponent);
    TestBed.inject(ErrorStore).report({ status: 500, title: 'Server failed' });
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-error-banner [role="alert"]')?.textContent).toContain('Server failed');
  });
});

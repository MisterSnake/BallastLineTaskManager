import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { appConfig } from '../../app.config';
import { ErrorStore } from '../errors/error-store';
import { problemDetailsInterceptor } from '../http/problem-details.interceptor';
import { AuthStore } from './auth-store';
import { authInterceptor } from './auth.interceptor';
import { Session } from './session';

const session: Session = {
  accessToken: 'the-token',
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  user: { id: 'user-1', displayName: 'Ana' },
};

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let store: AuthStore;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        // Ending a session navigates to the login page.
        provideRouter([{ path: 'login', children: [] }]),
        // The real pair, in the order of the application.
        provideHttpClient(withInterceptors([authInterceptor, problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    store = TestBed.inject(AuthStore);
    vi.spyOn(store, 'end');
  });

  afterEach(() => backend.verify());

  function get(url: string) {
    const result = firstValueFrom(http.get(url)).catch((error: unknown) => error);
    return { result, call: backend.expectOne(url) };
  }

  const unauthorized = { status: 401, statusText: 'Unauthorized' };

  it.each(['/api/auth/me', '/api/tasks?page=2', '/health'])('adds the bearer token to %s', (url) => {
    store.start(session);

    const { call } = get(url);

    expect(call.request.headers.get('Authorization')).toBe('Bearer the-token');
    call.flush({});
  });

  it('adds no header when signed out', () => {
    const { call } = get('/api/tasks');

    expect(call.request.headers.has('Authorization')).toBe(false);
    call.flush({});
  });

  it.each(['/api/auth/login', '/api/auth/register'])('never adds the token to %s', (url) => {
    store.start(session);

    const { call } = get(url);

    expect(call.request.headers.has('Authorization')).toBe(false);
    call.flush({});
  });

  it.each(['https://elsewhere.example/api/tasks', '//elsewhere.example/api/tasks'])(
    'never sends the token to another origin: %s',
    (url) => {
      store.start(session);

      const { call } = get(url);

      expect(call.request.headers.has('Authorization')).toBe(false);
      call.flush({});
    },
  );

  it('ends the session as expired when a call that carried the token gets 401', async () => {
    store.start(session);
    const { call, result } = get('/api/tasks');

    call.flush({ type: 'about:blank', title: 'Unauthorized', status: 401 }, unauthorized);

    await expect(result).resolves.toMatchObject({ status: 401 });
    expect(store.end).toHaveBeenCalledExactlyOnceWith('expired');
    expect(store.isAuthenticated()).toBe(false);
  });

  it.each([403, 500])('keeps the session when a call gets %i', async (status) => {
    store.start(session);
    const { call, result } = get('/api/tasks');

    call.flush(null, { status, statusText: 'Error' });

    await result;
    expect(store.end).not.toHaveBeenCalled();
  });

  it('does not end the session when a login gets 401', async () => {
    store.start(session);
    const { call, result } = get('/api/auth/login');

    call.flush(null, unauthorized);

    await result;
    expect(store.end).not.toHaveBeenCalled();
  });

  it('does not end a newer session when a call made with an older token gets 401', async () => {
    store.start(session);
    const { call, result } = get('/api/tasks');
    store.start({ ...session, accessToken: 'newer-token' });

    call.flush(null, unauthorized);

    await result;
    expect(store.token()).toBe('newer-token');
  });
});

describe('application HTTP configuration for authentication', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting()] });
  });

  it('attaches the token, and ends the session on 401 without a global error', async () => {
    const store = TestBed.inject(AuthStore);
    store.start(session);
    const result = firstValueFrom(TestBed.inject(HttpClient).get('/api/tasks')).catch((error: unknown) => error);

    const call = TestBed.inject(HttpTestingController).expectOne('/api/tasks');
    expect(call.request.headers.get('Authorization')).toBe('Bearer the-token');
    call.flush(null, { status: 401, statusText: 'Unauthorized' });

    await result;
    expect(store.isAuthenticated()).toBe(false);
    expect(TestBed.inject(ErrorStore).error()).toBeNull();
  });
});

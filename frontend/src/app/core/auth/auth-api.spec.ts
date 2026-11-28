import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { SKIP_GLOBAL_ERROR } from '../http/http-context-tokens';
import { AuthApi } from './auth-api';

describe('AuthApi', () => {
  let api: AuthApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(AuthApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('posts the credentials to the login endpoint and returns the session', async () => {
    const session = { accessToken: 't', expiresAt: '2026-11-28T13:00:00Z', user: { id: '1', displayName: 'Ana' } };
    const result = firstValueFrom(api.login({ email: 'ana@example.com', password: 'secret-123' }));

    const call = backend.expectOne('/api/auth/login');
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual({ email: 'ana@example.com', password: 'secret-123' });
    expect(call.request.context.get(SKIP_GLOBAL_ERROR)).toBe(true);
    call.flush(session);

    await expect(result).resolves.toEqual(session);
  });

  it('posts the account details to the register endpoint', async () => {
    const details = { email: 'ana@example.com', displayName: 'Ana', password: 'secret-123' };
    const result = firstValueFrom(api.register(details));

    const call = backend.expectOne('/api/auth/register');
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual(details);
    expect(call.request.context.get(SKIP_GLOBAL_ERROR)).toBe(true);
    call.flush(null, { status: 202, statusText: 'Accepted' });

    await expect(result).resolves.toBeNull();
  });
});

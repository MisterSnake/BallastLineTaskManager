import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { appConfig } from '../../app.config';
import { ErrorStore } from '../errors/error-store';
import { SKIP_GLOBAL_ERROR } from './http-context-tokens';
import { problemDetailsInterceptor } from './problem-details.interceptor';

describe('problemDetailsInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let store: ErrorStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    store = TestBed.inject(ErrorStore);
  });

  afterEach(() => backend.verify());

  function failingRequest(
    status: number,
    body: object,
    context?: HttpContext,
    headers?: Record<string, string>,
  ): Promise<unknown> {
    const result = firstValueFrom(http.get('/api/things', { context, headers })).then(
      () => expect.unreachable('the request should fail'),
      (error: unknown) => error,
    );
    backend.expectOne('/api/things').flush(body, { status, statusText: 'Error' });
    return result;
  }

  const serverError = { type: 'about:blank', title: 'Server failed', status: 500, traceId: 't-1' };
  const validationError = {
    type: 'about:blank',
    title: 'Validation failed',
    status: 400,
    errors: { name: ['Name is required.'] },
  };

  it('re-throws failures as an ApiError', async () => {
    const error = await failingRequest(500, serverError);

    expect(error).toStrictEqual({ status: 500, title: 'Server failed', traceId: 't-1' });
  });

  it('reports non-validation errors to the global error store', async () => {
    await failingRequest(500, serverError);

    expect(store.error()).toEqual({ status: 500, title: 'Server failed', traceId: 't-1' });
  });

  it('reports a 400 without field errors, because no form can show it', async () => {
    await failingRequest(400, { type: 'about:blank', title: 'Bad Request', status: 400 });

    expect(store.error()?.title).toBe('Bad Request');
  });

  it('passes validation errors to the caller without reporting them globally', async () => {
    const error = await failingRequest(400, validationError);

    expect(error).toMatchObject({ status: 400, fieldErrors: { name: ['Name is required.'] } });
    expect(store.error()).toBeNull();
  });

  it('does not report errors of requests that opt out with SKIP_GLOBAL_ERROR', async () => {
    const error = await failingRequest(500, serverError, new HttpContext().set(SKIP_GLOBAL_ERROR, true));

    expect(error).toMatchObject({ status: 500 });
    expect(store.error()).toBeNull();
  });

  const withToken = { Authorization: 'Bearer token' };
  const unauthorizedError = { type: 'about:blank', title: 'Unauthorized', status: 401 };

  it('does not report a 401 of a call that carried a token, which ends the session instead', async () => {
    const error = await failingRequest(401, unauthorizedError, undefined, withToken);

    expect(error).toMatchObject({ status: 401 });
    expect(store.error()).toBeNull();
  });

  it('reports a 401 of a call that carried no token', async () => {
    await failingRequest(401, unauthorizedError);

    expect(store.error()?.status).toBe(401);
  });

  it.each([403, 500])('still reports a %i of a call that carried a token', async (status) => {
    await failingRequest(status, { ...serverError, status }, undefined, withToken);

    expect(store.error()?.status).toBe(status);
  });

  it('leaves successful responses untouched', async () => {
    const result = firstValueFrom(http.get('/api/things'));
    backend.expectOne('/api/things').flush({ ok: true });

    await expect(result).resolves.toEqual({ ok: true });
    expect(store.error()).toBeNull();
  });
});

describe('application HTTP configuration', () => {
  it('registers the interceptor for every request', async () => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    const result = firstValueFrom(TestBed.inject(HttpClient).get('/api/things')).catch(
      (error: unknown) => error,
    );

    TestBed.inject(HttpTestingController)
      .expectOne('/api/things')
      .flush(null, { status: 500, statusText: 'Error' });

    await result;
    expect(TestBed.inject(ErrorStore).error()?.status).toBe(500);
  });
});

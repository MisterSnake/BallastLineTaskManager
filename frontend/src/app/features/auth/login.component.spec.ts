import { TestBed } from '@angular/core/testing';
import { AuthStore } from '../../core/auth/auth-store';
import { ErrorStore } from '../../core/errors/error-store';
import { LoginComponent } from './login.component';
import { problem, renderPage } from './testing';

describe('LoginComponent', () => {
  const session = {
    accessToken: 'token',
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    user: { id: 'user-1', displayName: 'Ana' },
  };
  const credentials = { email: 'ana@example.com', password: 'secret-123' };

  const render = (url?: string) => renderPage(LoginComponent, 'login', url);

  async function submitCredentials(url?: string) {
    const page = await render(url);
    await page.fill(credentials);
    await page.submit();
    return page;
  }

  async function failWith(status: number, body: object | null) {
    const page = await submitCredentials();
    page.backend.expectOne('/api/auth/login').flush(body, { status, statusText: 'Error' });
    await page.stable();
    return page;
  }

  it.each([
    ['both fields', { email: '', password: '' }, ['Email is required', 'Password is required']],
    ['the email', { email: '   ', password: 'x' }, ['Email is required', undefined]],
    ['the password', { email: 'ana@example.com', password: '' }, [undefined, 'Password is required']],
  ])('sends nothing and marks %s as required when empty', async (_, values, expected) => {
    const page = await render();
    await page.fill(values);

    await page.submit();

    page.backend.expectNone('/api/auth/login');
    expect([page.fieldError('email'), page.fieldError('password')]).toEqual(expected);
  });

  it('sends the credentials as typed', async () => {
    const page = await submitCredentials();

    const call = page.backend.expectOne('/api/auth/login');
    expect(call.request.body).toEqual(credentials);
  });

  it('starts the session and goes to the home page', async () => {
    const page = await submitCredentials();

    page.backend.expectOne('/api/auth/login').flush(session);
    await page.stable();

    expect(TestBed.inject(AuthStore).user()).toEqual(session.user);
    expect(page.router.url).toBe('/');
  });

  it('goes to the originally requested page', async () => {
    const page = await submitCredentials('/login?returnUrl=%2Ftasks%3Fpage%3D2');

    page.backend.expectOne('/api/auth/login').flush(session);
    await page.stable();

    expect(page.router.url).toBe('/tasks?page=2');
  });

  it.each(['https://elsewhere.example', '//elsewhere.example', 'tasks'])(
    'goes home when the requested page is not a path of the application: %s',
    async (returnUrl) => {
      const page = await submitCredentials(`/login?returnUrl=${encodeURIComponent(returnUrl)}`);

      page.backend.expectOne('/api/auth/login').flush(session);
      await page.stable();

      expect(page.router.url).toBe('/');
    },
  );

  it('shows one message in the form on 401, and nothing in the global display', async () => {
    const page = await failWith(401, problem(401, 'Invalid email or password'));

    expect(page.alert()).toBe('Invalid email or password');
    expect(page.element.querySelectorAll('[role="alert"], mat-error')).toHaveLength(1);
    expect(TestBed.inject(ErrorStore).error()).toBeNull();
    expect(TestBed.inject(AuthStore).isAuthenticated()).toBe(false);
  });

  it('asks the user to wait on 429', async () => {
    const page = await failWith(429, problem(429, 'Too Many Requests'));

    expect(page.alert()).toContain('wait');
    expect(TestBed.inject(ErrorStore).error()).toBeNull();
  });

  it('shows the title of any other failure in the form', async () => {
    const page = await failWith(500, problem(500, 'An unexpected error occurred.'));

    expect(page.alert()).toBe('An unexpected error occurred.');
    expect(TestBed.inject(ErrorStore).error()).toBeNull();
  });

  it('shows backend field errors next to their fields', async () => {
    const page = await failWith(400, problem(400, 'Invalid', { password: ['Password is too long.'] }));

    expect(page.fieldError('password')).toBe('Password is too long.');
  });

  it('disables the button and shows progress while the request is in progress', async () => {
    const page = await render();
    const progress = () => page.element.querySelector('mat-progress-bar');
    await page.fill(credentials);
    expect(page.submitButton().disabled).toBe(false);
    expect(progress()).toBeNull();

    await page.submit();

    expect(page.submitButton().disabled).toBe(true);
    expect(progress()).not.toBeNull();

    page.backend.expectOne('/api/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });
    await page.stable();

    expect(page.submitButton().disabled).toBe(false);
    expect(progress()).toBeNull();
  });

  it('clears the previous message when the user tries again', async () => {
    const page = await failWith(401, problem(401, 'Invalid email or password'));

    await page.submit();

    expect(page.alert()).toBeUndefined();
    page.backend.expectOne('/api/auth/login');
  });

  it('says that the session expired', async () => {
    const page = await render('/login?reason=expired');

    expect(page.element.textContent).toContain('Your session has expired');
  });

  it('says nothing about a session on a normal visit', async () => {
    const page = await render();

    expect(page.element.textContent).not.toContain('Your session has expired');
    expect(page.element.textContent).not.toContain('If the account could be created');
  });

  it('pre-fills the email from the URL', async () => {
    const page = await render('/login?email=ana%40example.com');

    expect(page.input('email').value).toBe('ana@example.com');
  });
});

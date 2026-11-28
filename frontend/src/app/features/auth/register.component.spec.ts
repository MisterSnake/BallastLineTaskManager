import { TestBed } from '@angular/core/testing';
import { AuthStore } from '../../core/auth/auth-store';
import { ErrorStore } from '../../core/errors/error-store';
import { RegisterComponent } from './register.component';
import { problem, renderPage } from './testing';

describe('RegisterComponent', () => {
  const valid = {
    email: 'ana@example.com',
    displayName: 'Ana',
    password: 'secret-123',
    confirmPassword: 'secret-123',
  };
  const fields = Object.keys(valid);

  const render = () => renderPage(RegisterComponent, 'register');
  type Page = Awaited<ReturnType<typeof render>>;

  async function submitForm(overrides: Partial<typeof valid> = {}): Promise<Page> {
    const page = await render();
    await page.fill({ ...valid, ...overrides });
    await page.submit();
    return page;
  }

  const invalidFields = (page: Page) => fields.filter((name) => page.fieldError(name) !== undefined);

  // Domain labels are limited to 63 characters, so a long address needs several of them.
  function emailOfLength(length: number): string {
    const prefix = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.`;
    return prefix + 'd'.repeat(length - prefix.length);
  }

  it('marks every field as required when the form is empty, and sends nothing', async () => {
    const page = await render();

    await page.submit();

    page.backend.expectNone('/api/auth/register');
    expect(invalidFields(page)).toEqual(fields);
  });

  // The same limits as the backend.
  it.each([
    ['an email that is not an address', 'email', { email: 'not-an-email' }],
    ['an email with a space inside', 'email', { email: 'ana smith@example.com' }],
    ['an email of 255 characters', 'email', { email: emailOfLength(255) }],
    ['a blank display name', 'displayName', { displayName: '   ' }],
    ['a display name of 101 characters', 'displayName', { displayName: 'a'.repeat(101) }],
    ['a password of 7 characters', 'password', { password: '1234567', confirmPassword: '1234567' }],
    ['a password of 129 characters', 'password', { password: 'a'.repeat(129), confirmPassword: 'a'.repeat(129) }],
    ['a confirmation that does not match', 'confirmPassword', { confirmPassword: 'secret-124' }],
  ])('rejects %s next to its field without sending', async (_, field, overrides) => {
    const page = await submitForm(overrides);

    page.backend.expectNone('/api/auth/register');
    expect(invalidFields(page)).toEqual([field]);
  });

  it.each([
    ['an email of 254 characters', { email: emailOfLength(254) }],
    ['an email with surrounding spaces', { email: ' Ana@Example.COM ' }],
    ['a display name of 100 characters, ignoring spaces', { displayName: `  ${'a'.repeat(100)}  ` }],
    ['8 lowercase letters', { password: 'abcdefgh', confirmPassword: 'abcdefgh' }],
    ['8 spaces', { password: ' '.repeat(8), confirmPassword: ' '.repeat(8) }],
    ['128 characters', { password: 'a'.repeat(128), confirmPassword: 'a'.repeat(128) }],
  ])('accepts %s', async (_, overrides) => {
    const page = await submitForm(overrides);

    expect(invalidFields(page)).toEqual([]);
    page.backend.expectOne('/api/auth/register');
  });

  it('notices when the password changes after the confirmation was entered', async () => {
    const page = await render();
    await page.fill(valid);

    await page.fill({ password: 'changed-123' });
    await page.submit();

    page.backend.expectNone('/api/auth/register');
    expect(page.fieldError('confirmPassword')).toBe('Passwords do not match');
  });

  it('sends the email, display name and password, but not the confirmation', async () => {
    const page = await submitForm();

    const call = page.backend.expectOne('/api/auth/register');
    expect(call.request.body).toEqual({ email: valid.email, displayName: 'Ana', password: valid.password });
  });

  it('goes to login with the email pre-filled on 202, without starting a session', async () => {
    const page = await submitForm({ email: ' ana@example.com ' });
    const navigate = vi.spyOn(page.router, 'navigate');

    page.backend.expectOne('/api/auth/register').flush(null, { status: 202, statusText: 'Accepted' });
    await page.stable();

    expect(page.router.url).toBe('/login?email=ana@example.com');
    expect(navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { email: 'ana@example.com' },
      state: { registered: true },
    });
    expect(TestBed.inject(AuthStore).isAuthenticated()).toBe(false);
  });

  it('shows backend field errors next to the matching fields until they change', async () => {
    const page = await submitForm();

    page.backend.expectOne('/api/auth/register').flush(
      problem(400, 'Invalid', { email: ['Email was refused.'], displayName: ['Name was refused.'] }),
      { status: 400, statusText: 'Bad Request' },
    );
    await page.stable();

    expect(page.fieldError('email')).toBe('Email was refused.');
    expect(page.fieldError('displayName')).toBe('Name was refused.');
    expect(page.alert()).toBeUndefined();
    expect(TestBed.inject(ErrorStore).error()).toBeNull();

    await page.fill({ email: 'other@example.com' });

    expect(page.fieldError('email')).toBeUndefined();
  });

  it.each([
    [429, 'Too Many Requests', 'wait'],
    [500, 'An unexpected error occurred.', 'An unexpected error occurred.'],
    [413, 'Content Too Large', 'Content Too Large'],
  ])('shows a %i failure in the form, not in the global display', async (status, title, expected) => {
    const page = await submitForm();

    page.backend.expectOne('/api/auth/register').flush(problem(status, title), { status, statusText: 'Error' });
    await page.stable();

    expect(page.alert()).toContain(expected);
    expect(TestBed.inject(ErrorStore).error()).toBeNull();
    expect(page.router.url).toBe('/register');
    expect(page.submitButton().disabled).toBe(false);
  });

  it('disables the button and shows progress while the request is in progress', async () => {
    const page = await submitForm();

    expect(page.submitButton().disabled).toBe(true);
    expect(page.element.querySelector('mat-progress-bar')).not.toBeNull();
  });
});

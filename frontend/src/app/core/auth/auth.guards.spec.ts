import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { LoginComponent } from '../../features/auth/login.component';
import { RegisterComponent } from '../../features/auth/register.component';
import { TaskListComponent } from '../../features/tasks/task-list.component';
import { AuthStore } from './auth-store';
import { authGuard } from './auth.guards';

describe('route guards', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    harness = await RouterTestingHarness.create();
  });

  const url = () => TestBed.inject(Router).url;

  function signIn(): void {
    TestBed.inject(AuthStore).start({
      accessToken: 'token',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      user: { id: 'user-1', displayName: 'Ana' },
    });
  }

  // `tasks/new` comes first, or "new" would be taken for a task id.
  it('keeps the lazily loaded task pages inside the guarded route', async () => {
    const guarded = routes.find((route) => route.canMatch?.includes(authGuard))!;
    const tasks = guarded.children!.filter((route) => route.path?.startsWith('tasks'));

    expect(tasks.map((route) => route.path)).toEqual(['tasks', 'tasks/new', 'tasks/:id']);
    for (const route of tasks) {
      await expect(route.loadComponent!() as Promise<unknown>).resolves.toBeTypeOf('function');
    }
  });

  describe('without a session', () => {
    it.each([
      ['/', '/login?returnUrl=%2F'],
      ['/status', '/login?returnUrl=%2Fstatus'],
      ['/some/deep/page?tab=2', '/login?returnUrl=%2Fsome%2Fdeep%2Fpage%3Ftab%3D2'],
      ['/tasks/abc', '/login?returnUrl=%2Ftasks%2Fabc'],
    ])('redirects %s to login, remembering the requested URL', async (requested, expected) => {
      await harness.navigateByUrl(requested, LoginComponent);

      expect(url()).toBe(expected);
    });

    it('shows the login page', async () => {
      await harness.navigateByUrl('/login', LoginComponent);

      expect(url()).toBe('/login');
    });

    it('shows the sign-up page', async () => {
      await harness.navigateByUrl('/register', RegisterComponent);

      expect(url()).toBe('/register');
    });
  });

  describe('with a session', () => {
    beforeEach(signIn);

    // The task list is loaded lazily, so its class is only known once its route has been loaded.
    async function expectTaskList(requested: string): Promise<void> {
      await harness.navigateByUrl(requested);

      expect(url()).toBe('/tasks');
      expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(TaskListComponent);
    }

    it('shows the task list at the application root', async () => {
      await expectTaskList('/');
    });

    it.each(['/login', '/register', '/login?returnUrl=%2Fx'])('redirects %s to the task list', async (requested) => {
      await expectTaskList(requested);
    });

    it('sends unknown URLs to the task list', async () => {
      await expectTaskList('/does-not-exist');
    });

    it('protects the pages again after the session ends', async () => {
      await expectTaskList('/');
      TestBed.inject(AuthStore).end('logout');
      await harness.fixture.whenStable();

      // What the back button would request.
      await harness.navigateByUrl('/', LoginComponent);

      expect(url()).toContain('/login');
    });
  });
});

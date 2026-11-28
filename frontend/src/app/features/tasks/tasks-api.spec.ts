import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { SKIP_GLOBAL_ERROR } from '../../core/http/http-context-tokens';
import { TaskInput } from './task.model';
import { TasksApi } from './tasks-api';

describe('TasksApi', () => {
  let api: TasksApi;
  let backend: HttpTestingController;

  const input: TaskInput = { title: 'Buy milk', description: null, status: 'Todo', dueDate: '2026-12-01' };
  const task = { id: 'abc', ...input, createdAt: '2026-11-28T09:00:00Z', updatedAt: '2026-11-28T09:00:00Z' };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(TasksApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('lists a page of tasks', async () => {
    const page = { items: [task], page: 2, pageSize: 10, totalCount: 11 };
    const result = firstValueFrom(api.list({ page: 2, pageSize: 10 }));

    const call = backend.expectOne('/api/tasks?page=2&pageSize=10');
    expect(call.request.method).toBe('GET');
    call.flush(page);

    await expect(result).resolves.toEqual(page);
  });

  it('adds the status only when one is set', () => {
    api.list({ page: 1, pageSize: 20, status: 'Done' }).subscribe();

    backend.expectOne('/api/tasks?page=1&pageSize=20&status=Done').flush({});
  });

  it('gets one task, leaving its errors to the calling view', async () => {
    const result = firstValueFrom(api.get('abc'));

    const call = backend.expectOne('/api/tasks/abc');
    expect(call.request.method).toBe('GET');
    expect(call.request.context.get(SKIP_GLOBAL_ERROR)).toBe(true);
    call.flush(task);

    await expect(result).resolves.toEqual(task);
  });

  // The id comes from the URL, so it must not be able to change which endpoint is called.
  it('encodes the id', () => {
    api.get('../auth/me').subscribe();

    backend.expectOne('/api/tasks/..%2Fauth%2Fme').flush(task);
  });

  it('creates a task', async () => {
    const result = firstValueFrom(api.create(input));

    const call = backend.expectOne('/api/tasks');
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual(input);
    call.flush(task, { status: 201, statusText: 'Created' });

    await expect(result).resolves.toEqual(task);
  });

  it('replaces a task', async () => {
    const result = firstValueFrom(api.update('abc', input));

    const call = backend.expectOne('/api/tasks/abc');
    expect(call.request.method).toBe('PUT');
    expect(call.request.body).toEqual(input);
    call.flush(task);

    await expect(result).resolves.toEqual(task);
  });

  it('removes a task', async () => {
    const result = firstValueFrom(api.remove('abc'));

    const call = backend.expectOne('/api/tasks/abc');
    expect(call.request.method).toBe('DELETE');
    call.flush(null, { status: 204, statusText: 'No Content' });

    await expect(result).resolves.toBeNull();
  });
});

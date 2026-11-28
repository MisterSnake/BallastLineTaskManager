import { OverlayContainer } from '@angular/cdk/overlay';
import { TestBed } from '@angular/core/testing';
import { ErrorStore } from '../../core/errors/error-store';
import { problem } from '../auth/testing';
import { TaskEditComponent } from './task-edit.component';
import { aTask, renderTaskPage, settle } from './testing';

describe('TaskEditComponent', () => {
  const renderNew = () => renderTaskPage(TaskEditComponent, 'tasks/new', '/tasks/new');
  const renderExisting = () => renderTaskPage(TaskEditComponent, 'tasks/:id', '/tasks/task-1');
  type Page = Awaited<ReturnType<typeof renderNew>>;

  const errorStore = () => TestBed.inject(ErrorStore);
  const snackBar = () => document.querySelector('mat-snack-bar-container')?.textContent;
  const control = (page: Page, name: string) =>
    page.element.querySelector<HTMLInputElement>(`[formControlName="${name}"]`)!;
  const fieldError = (page: Page, name: string) =>
    control(page, name).closest('mat-form-field')!.querySelector('mat-error')?.textContent?.trim();
  const submitButton = (page: Page) => page.element.querySelector<HTMLButtonElement>('button[type="submit"]')!;

  async function fill(page: Page, values: Record<string, string>): Promise<void> {
    for (const [name, value] of Object.entries(values)) {
      control(page, name).value = value;
      control(page, name).dispatchEvent(new Event('input'));
    }
    await settle();
  }

  async function respond(page: Page, url: string, body: object | null, status = 200): Promise<void> {
    const call = page.backend.expectOne(url);

    if (status < 400) {
      call.flush(body, { status, statusText: 'OK' });
    } else {
      call.flush(body, { status, statusText: 'Error' });
    }
    await settle();
  }

  async function loadedPage(task = aTask()): Promise<Page> {
    const page = await renderExisting();
    await respond(page, '/api/tasks/task-1', task);
    return page;
  }

  // Snack bars stay in the overlay after their test.
  afterEach(() => TestBed.inject(OverlayContainer).ngOnDestroy());

  describe('on /tasks/new', () => {
    it('shows an empty form without loading anything', async () => {
      const page = await renderNew();

      page.backend.expectNone(() => true);
      expect(page.find('h2')?.textContent).toContain('New task');
      expect(control(page, 'title').value).toBe('');
    });

    it('creates the task, returns to the list and confirms', async () => {
      const page = await renderNew();
      await fill(page, { title: 'Buy milk', dueDate: '12/31/2999' });

      await page.click(submitButton(page));

      expect(submitButton(page).disabled).toBe(true);
      const call = page.backend.expectOne('/api/tasks');
      expect(call.request.method).toBe('POST');
      expect(call.request.body).toEqual({
        title: 'Buy milk',
        description: null,
        status: 'Todo',
        dueDate: '2999-12-31',
      });
      call.flush(aTask(), { status: 201, statusText: 'Created' });
      await settle();

      expect(page.router.url).toBe('/tasks');
      expect(snackBar()).toContain('Task created');
    });

    it('sends nothing on cancel, and returns to the list', async () => {
      const page = await renderNew();
      await fill(page, { title: 'Buy milk', dueDate: '12/31/2999' });

      await page.click(page.find('button[data-action="cancel"]'));

      page.backend.expectNone(() => true);
      expect(page.router.url).toBe('/tasks');
    });

    it('shows backend field errors next to their fields and lets the user try again', async () => {
      const page = await renderNew();
      await fill(page, { title: 'Buy milk', dueDate: '12/31/2999' });
      await page.click(submitButton(page));

      await respond(page, '/api/tasks', problem(400, 'Invalid', { dueDate: ['Due date was refused.'] }), 400);

      expect(fieldError(page, 'dueDate')).toBe('Due date was refused.');
      expect(control(page, 'title').value).toBe('Buy milk');
      expect(submitButton(page).disabled).toBe(false);
      expect(errorStore().error()).toBeNull();
      expect(page.router.url).toBe('/tasks/new');
    });

    it('stays on the form when saving fails, and leaves the error to the global display', async () => {
      const page = await renderNew();
      await fill(page, { title: 'Buy milk', dueDate: '12/31/2999' });
      await page.click(submitButton(page));

      await respond(page, '/api/tasks', problem(500, 'Boom'), 500);

      expect(errorStore().error()?.title).toBe('Boom');
      expect(submitButton(page).disabled).toBe(false);
      expect(page.router.url).toBe('/tasks/new');
    });
  });

  describe('on /tasks/:id', () => {
    it('shows a loading indicator, then the form filled with the task', async () => {
      const page = await renderExisting();
      expect(page.find('[data-testid="loading"]')).not.toBeNull();
      expect(page.find('form')).toBeNull();

      await respond(page, '/api/tasks/task-1', aTask({ title: 'Stored title' }));

      expect(page.find('[data-testid="loading"]')).toBeNull();
      expect(page.find('h2')?.textContent).toContain('Edit task');
      expect(control(page, 'title').value).toBe('Stored title');
    });

    it('updates the task, returns to the list and confirms', async () => {
      const page = await loadedPage(aTask({ status: 'Done', dueDate: '2000-01-01' }));
      await fill(page, { title: 'New title' });

      await page.click(submitButton(page));

      const call = page.backend.expectOne('/api/tasks/task-1');
      expect(call.request.method).toBe('PUT');
      expect(call.request.body).toEqual({
        title: 'New title',
        description: null,
        status: 'Done',
        dueDate: '2000-01-01',
      });
      call.flush(aTask());
      await settle();

      expect(page.router.url).toBe('/tasks');
      expect(snackBar()).toContain('Task updated');
    });

    it('passes the field errors of a 400 to the form', async () => {
      const page = await loadedPage();
      await page.click(submitButton(page));

      await respond(page, '/api/tasks/task-1', problem(400, 'Invalid', { title: ['Title was refused.'] }), 400);

      expect(fieldError(page, 'title')).toBe('Title was refused.');
      expect(errorStore().error()).toBeNull();
    });

    it('shows "Task not found" with a way back on 404, and nothing in the global display', async () => {
      const page = await renderExisting();

      await respond(page, '/api/tasks/task-1', problem(404, 'Task not found'), 404);

      const card = page.find('[data-testid="not-found"]')!;
      expect(card.textContent).toContain('Task not found');
      expect(card.querySelector('a')?.getAttribute('href')).toBe('/tasks');
      expect(page.find('form')).toBeNull();
      expect(errorStore().error()).toBeNull();
    });

    it('reports another load failure to the global display, and shows no form', async () => {
      const page = await renderExisting();

      await respond(page, '/api/tasks/task-1', problem(500, 'Boom'), 500);

      expect(errorStore().error()?.title).toBe('Boom');
      expect(page.find('form')).toBeNull();
      expect(page.find('[data-testid="not-found"]')).toBeNull();
      expect(page.find('[data-testid="load-failed"] a')?.getAttribute('href')).toBe('/tasks');
    });

    it('loads the other task when the id in the URL changes', async () => {
      const page = await loadedPage();

      await page.harness.navigateByUrl('/tasks/task-2');
      await settle();

      expect(page.element.querySelector('form')).toBeNull();
      await respond(page, '/api/tasks/task-2', aTask({ id: 'task-2', title: 'Other' }));
      expect(control(page, 'title').value).toBe('Other');
    });
  });
});

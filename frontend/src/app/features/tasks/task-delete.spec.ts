import { OverlayContainer } from '@angular/cdk/overlay';
import { TestBed } from '@angular/core/testing';
import { ErrorStore } from '../../core/errors/error-store';
import { problem } from '../auth/testing';
import { TaskEditComponent } from './task-edit.component';
import { TaskListComponent } from './task-list.component';
import { Task } from './task.model';
import { aTask, pageOf, renderTaskPage, settle } from './testing';

describe('deleting a task', () => {
  const dialog = () => document.querySelector<HTMLElement>('mat-dialog-container');
  const snackBar = () => document.querySelector('mat-snack-bar-container')?.textContent;
  const noContent = { status: 204, statusText: 'No Content' };

  /** Presses a button of the dialog and waits for the dialog to close. */
  async function answerDialog(action: 'cancel' | 'confirm'): Promise<void> {
    dialog()!.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!.click();
    await vi.waitFor(() => expect(dialog()).toBeNull());
    await settle();
  }

  // Dialogs and snack bars stay in the overlay after their test.
  afterEach(() => TestBed.inject(OverlayContainer).ngOnDestroy());

  describe('from the list', () => {
    async function listPage(url: string, items: Task[], totalCount = items.length, compact = false) {
      const page = await renderTaskPage(TaskListComponent, 'tasks', url, { compact });
      page.backend.expectOne((request) => request.url === '/api/tasks').flush(pageOf(items, { totalCount }));
      await settle();
      return page;
    }

    const first = aTask({ id: 'task-1', title: 'Buy milk' });
    const second = aTask({ id: 'task-2', title: 'Walk the dog' });

    it.each([false, true])('names the task in the confirmation dialog (compact: %s)', async (compact) => {
      const page = await listPage('/tasks', [first, second], 2, compact);

      await page.click(page.all('[data-action="delete"]')[1]);

      expect(dialog()!.textContent).toContain('Walk the dog');
      page.backend.expectNone('/api/tasks/task-2');
    });

    it('sends nothing when the dialog is cancelled', async () => {
      const page = await listPage('/tasks', [first]);
      await page.click(page.find('[data-action="delete"]'));

      await answerDialog('cancel');

      page.backend.expectNone(() => true);
      expect(page.all('[data-testid="task"]')).toHaveLength(1);
    });

    it('deletes, reloads the list and confirms', async () => {
      const page = await listPage('/tasks', [first, second]);
      await page.click(page.find('[data-action="delete"]'));

      await answerDialog('confirm');
      const call = page.backend.expectOne('/api/tasks/task-1');
      expect(call.request.method).toBe('DELETE');
      call.flush(null, noContent);
      await settle();
      page.backend.expectOne('/api/tasks?page=1&pageSize=20').flush(pageOf([second]));
      await settle();

      expect(page.all('[data-testid="task"]')).toHaveLength(1);
      expect(page.element.textContent).not.toContain('Buy milk');
      expect(snackBar()).toContain('Task deleted');
    });

    it('goes to the previous page after deleting the only task of a later page', async () => {
      const page = await listPage('/tasks?page=2&status=Todo', [first], 21);
      await page.click(page.find('[data-action="delete"]'));

      await answerDialog('confirm');
      page.backend.expectOne('/api/tasks/task-1').flush(null, noContent);
      await settle();

      expect(page.router.url).toBe('/tasks?page=1&status=Todo');
      page.backend.expectOne('/api/tasks?page=1&pageSize=20&status=Todo').flush(pageOf([second]));
    });

    it('stays on page 1 after deleting its only task', async () => {
      const page = await listPage('/tasks', [first]);
      await page.click(page.find('[data-action="delete"]'));

      await answerDialog('confirm');
      page.backend.expectOne('/api/tasks/task-1').flush(null, noContent);
      await settle();
      page.backend.expectOne('/api/tasks?page=1&pageSize=20').flush(pageOf([]));
      await settle();

      expect(page.find('[data-testid="empty"]')).not.toBeNull();
    });

    // For example, the task was already deleted in another tab.
    it('reloads and does not confirm when deleting fails', async () => {
      const page = await listPage('/tasks', [first]);
      await page.click(page.find('[data-action="delete"]'));

      await answerDialog('confirm');
      page.backend
        .expectOne('/api/tasks/task-1')
        .flush(problem(404, 'Task not found'), { status: 404, statusText: 'Not Found' });
      await settle();

      page.backend.expectOne('/api/tasks?page=1&pageSize=20');
      expect(TestBed.inject(ErrorStore).error()?.title).toBe('Task not found');
      expect(snackBar()).toBeUndefined();
    });
  });

  describe('from the edit page', () => {
    async function editPage() {
      const page = await renderTaskPage(TaskEditComponent, 'tasks/:id', '/tasks/task-1');
      page.backend.expectOne('/api/tasks/task-1').flush(aTask({ title: 'Buy milk' }));
      await settle();
      return page;
    }

    it('has no delete action for a new task', async () => {
      const page = await renderTaskPage(TaskEditComponent, 'tasks/new', '/tasks/new');

      expect(page.find('[data-action="delete"]')).toBeNull();
    });

    it('sends nothing when the dialog is cancelled', async () => {
      const page = await editPage();
      await page.click(page.find('[data-action="delete"]'));
      expect(dialog()!.textContent).toContain('Buy milk');

      await answerDialog('cancel');

      page.backend.expectNone(() => true);
      expect(page.router.url).toBe('/tasks/task-1');
    });

    it('deletes, returns to the list and confirms', async () => {
      const page = await editPage();
      await page.click(page.find('[data-action="delete"]'));

      await answerDialog('confirm');
      const call = page.backend.expectOne('/api/tasks/task-1');
      expect(call.request.method).toBe('DELETE');
      call.flush(null, noContent);
      await settle();

      expect(page.router.url).toBe('/tasks');
      expect(snackBar()).toContain('Task deleted');
    });

    it('stays on the page when deleting fails', async () => {
      const page = await editPage();
      await page.click(page.find('[data-action="delete"]'));

      await answerDialog('confirm');
      page.backend
        .expectOne('/api/tasks/task-1')
        .flush(problem(500, 'Boom'), { status: 500, statusText: 'Error' });
      await settle();

      expect(page.router.url).toBe('/tasks/task-1');
      expect(TestBed.inject(ErrorStore).error()?.title).toBe('Boom');
      expect(page.find('[data-action="delete"]')).not.toBeNull();
    });
  });
});

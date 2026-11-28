import { TestBed } from '@angular/core/testing';
import { MatPaginator } from '@angular/material/paginator';
import { By } from '@angular/platform-browser';
import { ErrorStore } from '../../core/errors/error-store';
import { localToday } from './task-date';
import { TaskListComponent } from './task-list.component';
import { Task } from './task.model';
import { aTask, pageOf, renderTaskPage, settle } from './testing';

describe('TaskListComponent', () => {
  const render = (url = '/tasks', options?: { compact: boolean }) =>
    renderTaskPage(TaskListComponent, 'tasks', url, options);
  type Page = Awaited<ReturnType<typeof render>>;

  const pendingList = (page: Page) => page.backend.expectOne((request) => request.url === '/api/tasks');

  async function answer(page: Page, items: Task[], options?: Parameters<typeof pageOf>[1]) {
    pendingList(page).flush(pageOf(items, options));
    await settle();
  }

  const rows = (page: Page) => page.all('[data-testid="task"]');
  const paginator = (page: Page) =>
    page.harness.routeDebugElement!.query(By.directive(MatPaginator)).componentInstance as MatPaginator;
  const filter = (page: Page, label: string) =>
    page.all('mat-button-toggle button').find((button) => button.textContent?.trim() === label)!;

  describe('query parameters', () => {
    it('requests page 1 of 20 without a status by default', async () => {
      const page = await render();

      expect(pendingList(page).request.urlWithParams).toBe('/api/tasks?page=1&pageSize=20');
    });

    it('honors the page, page size and status of the URL on load', async () => {
      const page = await render('/tasks?page=2&pageSize=10&status=Done');

      expect(pendingList(page).request.urlWithParams).toBe('/api/tasks?page=2&pageSize=10&status=Done');
    });

    it.each(['page=0&pageSize=101&status=Archived', 'page=abc&pageSize=15&status=done', 'page=1.5&pageSize=-10'])(
      'falls back to the defaults for the invalid values of %s',
      async (query) => {
        const page = await render(`/tasks?${query}`);

        expect(pendingList(page).request.urlWithParams).toBe('/api/tasks?page=1&pageSize=20');
      },
    );
  });

  it('shows a loading indicator while waiting', async () => {
    const page = await render();

    expect(page.find('[data-testid="loading"]')).not.toBeNull();
    expect(page.find('[data-testid="empty"]')).toBeNull();

    await answer(page, [aTask()]);

    expect(page.find('[data-testid="loading"]')).toBeNull();
  });

  it('shows the title, status and due date of each task in the order of the backend', async () => {
    const page = await render();

    await answer(page, [
      aTask({ id: 'b', title: 'Second letter', status: 'InProgress', dueDate: '2999-01-05' }),
      aTask({ id: 'a', title: 'First letter', status: 'Done', dueDate: '2999-02-01' }),
    ]);

    const [first, second] = rows(page).map((row) => row.textContent);
    expect(first).toContain('Second letter');
    expect(first).toContain('In progress');
    expect(first).toContain('Jan 5, 2999');
    expect(second).toContain('First letter');
    expect(second).toContain('Done');
    expect(rows(page)[0].querySelector('a')?.getAttribute('href')).toBe('/tasks/b');
  });

  it('marks as overdue only the unfinished tasks due before today', async () => {
    const page = await render();

    await answer(page, [
      aTask({ id: '1', status: 'Todo', dueDate: '2000-01-01' }),
      aTask({ id: '2', status: 'InProgress', dueDate: '2000-01-01' }),
      aTask({ id: '3', status: 'Done', dueDate: '2000-01-01' }),
      aTask({ id: '4', status: 'Todo', dueDate: localToday() }),
    ]);

    expect(rows(page).map((row) => row.querySelector('[data-testid="overdue"]') !== null)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it('offers to create a task when there are none', async () => {
    const page = await render();

    await answer(page, []);

    const empty = page.find('[data-testid="empty"]')!;
    expect(empty.querySelector('a[data-action="new-task"]')?.getAttribute('href')).toBe('/tasks/new');
    expect(rows(page)).toHaveLength(0);
  });

  // For example, a shared URL whose page no longer exists.
  it('keeps the paginator on a page beyond the end', async () => {
    const page = await render('/tasks?page=3');

    await answer(page, [], { page: 3, totalCount: 25 });

    expect(page.find('[data-testid="empty"]')!.textContent).toContain('No tasks on this page');
    expect(page.find('mat-paginator')).not.toBeNull();
  });

  it('shows no empty state when loading fails, and leaves the error to the global display', async () => {
    const page = await render();

    pendingList(page).flush(
      { type: 'about:blank', title: 'Boom', status: 500 },
      { status: 500, statusText: 'Error' },
    );
    await settle();

    expect(TestBed.inject(ErrorStore).error()?.title).toBe('Boom');
    expect(page.find('[data-testid="empty"]')).toBeNull();
    expect(page.find('[data-testid="loading"]')).toBeNull();
  });

  describe('pagination', () => {
    it('shows the total and the current page', async () => {
      const page = await render('/tasks?page=2');

      await answer(page, [aTask()], { page: 2, totalCount: 25 });

      expect([paginator(page).length, paginator(page).pageIndex, paginator(page).pageSize]).toEqual([25, 1, 20]);
      expect(paginator(page).pageSizeOptions).toEqual([10, 20, 50]);
    });

    it('moves to the next page', async () => {
      const page = await render();
      await answer(page, [aTask()], { totalCount: 25 });

      await page.click(page.find('.mat-mdc-paginator-navigation-next'));

      expect(page.router.url).toBe('/tasks?page=2&pageSize=20');
      expect(pendingList(page).request.urlWithParams).toBe('/api/tasks?page=2&pageSize=20');
    });

    it('returns to page 1 when the page size changes', async () => {
      const page = await render('/tasks?page=2&status=Done');
      await answer(page, [aTask()], { page: 2, totalCount: 25 });

      paginator(page)._changePageSize(50);
      await settle();

      expect(pendingList(page).request.urlWithParams).toBe('/api/tasks?page=1&pageSize=50&status=Done');
    });
  });

  describe('status filter', () => {
    it('requests page 1 of the selected status', async () => {
      const page = await render('/tasks?page=3');
      await answer(page, [aTask()], { page: 3, totalCount: 45 });

      await page.click(filter(page, 'In progress'));

      expect(page.router.url).toBe('/tasks?page=1&status=InProgress');
      expect(pendingList(page).request.urlWithParams).toBe('/api/tasks?page=1&pageSize=20&status=InProgress');
    });

    it('removes the status when "All" is selected', async () => {
      const page = await render('/tasks?page=2&status=Done');
      await answer(page, [aTask()], { page: 2, totalCount: 25 });

      await page.click(filter(page, 'All'));

      expect(page.router.url).toBe('/tasks?page=1');
      expect(pendingList(page).request.urlWithParams).toBe('/api/tasks?page=1&pageSize=20');
    });

    it('stays available when no task matches', async () => {
      const page = await render('/tasks?status=Done');

      await answer(page, []);

      expect(page.find('[data-testid="empty"]')!.textContent).toContain('No tasks with this status');
      expect(filter(page, 'All')).toBeDefined();
    });
  });

  describe('layout', () => {
    it('is a table on a wide screen', async () => {
      const page = await render();

      await answer(page, [aTask()]);

      expect(page.find('table')).not.toBeNull();
      expect(page.find('mat-card[data-testid="task"]')).toBeNull();
    });

    it('is a list of cards on a screen 600px wide or narrower', async () => {
      const page = await render('/tasks', { compact: true });

      await answer(page, [aTask({ title: 'On a phone' })]);

      expect(page.find('table')).toBeNull();
      const card = page.find('mat-card[data-testid="task"]')!;
      expect(card.textContent).toContain('On a phone');
      expect(card.querySelector('[data-action="edit"]')?.getAttribute('href')).toBe('/tasks/task-1');
    });
  });
});

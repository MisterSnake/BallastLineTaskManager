import { BreakpointObserver } from '@angular/cdk/layout';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, computed, inject } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { filter, map, switchMap } from 'rxjs';
import { confirmDelete } from './confirm-delete.dialog';
import { fromIsoDate, localToday } from './task-date';
import { STATUS_LABELS, TASK_STATUSES, Task, TaskListParams, TaskStatus, isTaskStatus } from './task.model';
import { TasksApi } from './tasks-api';

const COMPACT_QUERY = '(max-width: 600px)';
const PAGE_SIZES = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;
const ALL = 'All';

interface TaskRow extends Task {
  due: Date;
  overdue: boolean;
}

/**
 * One page of the user's tasks. The page, page size and status filter live in the URL, so that reloading,
 * sharing and the back button keep them. The controls only change the URL, and the URL drives the request.
 */
@Component({
  selector: 'app-task-list',
  imports: [
    DatePipe,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatChipsModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatTableModule,
    NgTemplateOutlet,
    RouterLink,
  ],
  templateUrl: './task-list.component.html',
  styleUrl: './task-list.component.scss',
})
export class TaskListComponent {
  private readonly api = inject(TasksApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly statuses = TASK_STATUSES;
  protected readonly labels = STATUS_LABELS;
  protected readonly all = ALL;
  protected readonly columns = ['title', 'status', 'dueDate', 'actions'];

  protected readonly isCompact = toSignal(
    inject(BreakpointObserver)
      .observe(COMPACT_QUERY)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  private readonly queryParams = toSignal(this.route.queryParamMap, { requireSync: true });

  /** The request that the URL asks for. Invalid values fall back to the defaults. */
  protected readonly params = computed<TaskListParams>(
    () => {
      const query = this.queryParams();
      const page = Number(query.get('page'));
      const pageSize = Number(query.get('pageSize'));
      const status = query.get('status');

      return {
        page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
        pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE,
        status: isTaskStatus(status) ? status : undefined,
      };
    },
    { equal: (a, b) => a.page === b.page && a.pageSize === b.pageSize && a.status === b.status },
  );

  // Failures are reported to the global error display by the HTTP interceptor.
  protected readonly tasks = rxResource({
    params: () => this.params(),
    stream: ({ params }) => this.api.list(params),
  });

  private readonly result = computed(() => (this.tasks.hasValue() ? this.tasks.value() : undefined));

  protected readonly loaded = computed(() => this.result() !== undefined);
  protected readonly totalCount = computed(() => this.result()?.totalCount ?? 0);

  protected readonly rows = computed<TaskRow[]>(() => {
    const today = localToday();

    return (this.result()?.items ?? []).map((task) => ({
      ...task,
      due: fromIsoDate(task.dueDate),
      // Dates in this format sort as text.
      overdue: task.status !== 'Done' && task.dueDate < today,
    }));
  });

  /** Types the untyped context of a template. */
  protected asRow(task: unknown): TaskRow {
    return task as TaskRow;
  }

  protected filterBy(status: TaskStatus | typeof ALL): void {
    this.show({ page: 1, status: status === ALL ? null : status });
  }

  protected changePage({ pageIndex, pageSize }: PageEvent): void {
    // The pages shift when their size changes, so the list starts over.
    this.show({ page: pageSize === this.params().pageSize ? pageIndex + 1 : 1, pageSize });
  }

  protected remove(task: Task): void {
    confirmDelete(this.dialog, task)
      .pipe(
        filter(Boolean),
        switchMap(() => this.api.remove(task.id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.snackBar.open('Task deleted', 'Dismiss', { duration: 4000 });
          this.reloadAfterRemoval();
        },
        // The interceptor has reported the failure. The list may be out of date, so it is read again.
        error: () => this.tasks.reload(),
      });
  }

  private reloadAfterRemoval(): void {
    const { page } = this.params();

    // The page would now be empty. Changing the URL requests the previous one.
    if (page > 1 && this.rows().length === 1) {
      this.show({ page: page - 1 });
    } else {
      this.tasks.reload();
    }
  }

  private show(queryParams: Params): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge' });
  }
}

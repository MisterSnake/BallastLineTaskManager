import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { filter, switchMap } from 'rxjs';
import { ErrorStore } from '../../core/errors/error-store';
import { ApiError } from '../../core/http/api-error';
import { confirmDelete } from './confirm-delete.dialog';
import { TaskFormComponent } from './task-form.component';
import { Task, TaskInput } from './task.model';
import { TasksApi } from './tasks-api';

type LoadState = 'loading' | 'ready' | 'not-found' | 'failed';

/** The page that creates a task (`/tasks/new`) or edits one (`/tasks/:id`). */
@Component({
  selector: 'app-task-edit',
  imports: [MatButtonModule, MatCardModule, MatProgressBarModule, RouterLink, TaskFormComponent],
  templateUrl: './task-edit.component.html',
  styleUrl: './task-edit.component.scss',
})
export class TaskEditComponent {
  private readonly api = inject(TasksApi);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly errorStore = inject(ErrorStore);
  private readonly destroyRef = inject(DestroyRef);

  /** The id in the URL; there is none when creating. */
  readonly id = input<string>();

  protected readonly state = signal<LoadState>('loading');
  protected readonly task = signal<Task | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly serverErrors = signal<Record<string, string[]> | undefined>(undefined);

  constructor() {
    // Runs again when the URL moves to another task, and cancels the request that is no longer wanted.
    effect((onCleanup) => {
      const id = this.id();

      this.task.set(undefined);
      this.serverErrors.set(undefined);
      this.saving.set(false);
      this.state.set(id === undefined ? 'ready' : 'loading');

      if (id === undefined) {
        return;
      }

      const load = this.api.get(id).subscribe({
        next: (task) => {
          this.task.set(task);
          this.state.set('ready');
        },
        error: (error: ApiError) => {
          if (error.status === 404) {
            this.state.set('not-found');
          } else {
            this.state.set('failed');
            // The request skips the global display so that a 404 can be shown here, so report the rest by hand.
            // A rejected token is not reported, because it ends the session.
            if (error.status !== 401) {
              this.errorStore.report(error);
            }
          }
        },
      });

      onCleanup(() => load.unsubscribe());
    });
  }

  protected save(input: TaskInput): void {
    const id = this.id();

    this.saving.set(true);
    this.serverErrors.set(undefined);

    const request = id === undefined ? this.api.create(input) : this.api.update(id, input);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.leave(id === undefined ? 'Task created' : 'Task updated'),
      // Field errors belong to the form. The interceptor has already reported any other failure.
      error: (error: ApiError) => {
        this.saving.set(false);
        this.serverErrors.set(error.fieldErrors);
      },
    });
  }

  protected remove(task: Task): void {
    confirmDelete(this.dialog, task)
      .pipe(
        filter(Boolean),
        switchMap(() => this.api.remove(task.id)),
        takeUntilDestroyed(this.destroyRef),
      )
      // A failure is reported by the interceptor, and the page stays as it is.
      .subscribe({ next: () => this.leave('Task deleted'), error: () => undefined });
  }

  protected cancel(): void {
    void this.router.navigate(['/tasks']);
  }

  private leave(confirmation: string): void {
    void this.router.navigate(['/tasks']);
    this.snackBar.open(confirmation, 'Dismiss', { duration: 4000 });
  }
}

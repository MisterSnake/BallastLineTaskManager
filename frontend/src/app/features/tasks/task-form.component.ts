import { Component, OnChanges, SimpleChanges, computed, inject, input, output } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { trimmedText } from '../auth/auth-validators';
import { applyFieldErrors } from '../auth/auth-errors';
import { fromIsoDate, localToday, toIsoDate } from './task-date';
import { STATUS_LABELS, TASK_LIMITS, TASK_STATUSES, Task, TaskInput, TaskStatus } from './task.model';

/**
 * The fields of a task, for creating and editing. It only collects and checks input: its host loads the task,
 * saves it and passes the backend's field errors back.
 */
@Component({
  selector: 'app-task-form',
  imports: [
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    ReactiveFormsModule,
  ],
  templateUrl: './task-form.component.html',
  styleUrl: './task-form.component.scss',
})
export class TaskFormComponent implements OnChanges {
  /** The task to edit, or nothing to create one. */
  readonly task = input<Task>();
  readonly serverErrors = input<Record<string, string[]>>();
  readonly saving = input(false);

  readonly save = output<TaskInput>();
  readonly cancelled = output<void>();

  protected readonly limits = TASK_LIMITS;
  protected readonly statuses = TASK_STATUSES;
  protected readonly labels = STATUS_LABELS;

  protected readonly form = inject(FormBuilder).group({
    title: new FormControl('', { nonNullable: true, validators: trimmedText(TASK_LIMITS.titleMaxLength) }),
    description: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(TASK_LIMITS.descriptionMaxLength),
    }),
    status: new FormControl<TaskStatus>('Todo', { nonNullable: true, validators: Validators.required }),
    // The date picker adds the checks of the minimum and the filter below.
    dueDate: new FormControl<Date | null>(null, Validators.required),
  });

  // As in the backend, a stored due date stays valid after it has passed; only a new one must not be past.
  // The picker therefore offers today and later, plus the stored date.
  protected readonly minDate = computed(() => {
    const today = localToday();
    const stored = this.task()?.dueDate;

    return fromIsoDate(stored && stored < today ? stored : today);
  });

  protected readonly selectableDates = computed(() => {
    const stored = this.task()?.dueDate;

    return (date: Date | null): boolean => {
      if (!date) {
        return true;
      }

      const day = toIsoDate(date);
      return day >= localToday() || day === stored;
    };
  });

  ngOnChanges(changes: SimpleChanges): void {
    const task = this.task();

    if (changes['task'] && task) {
      this.form.setValue({
        title: task.title,
        description: task.description ?? '',
        status: task.status,
        dueDate: fromIsoDate(task.dueDate),
      });
    }

    const fieldErrors = this.serverErrors();

    if (changes['serverErrors'] && fieldErrors) {
      applyFieldErrors(this.form, { status: 400, title: '', fieldErrors });
    }
  }

  protected submit(): void {
    if (this.form.invalid || this.saving()) {
      return;
    }

    const { title, description, status, dueDate } = this.form.getRawValue();

    this.save.emit({
      title: title.trim(),
      description: description.trim() ? description : null,
      status,
      // The form is valid, so there is a date.
      dueDate: toIsoDate(dueDate!),
    });
  }
}

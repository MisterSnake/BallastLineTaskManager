export const TASK_STATUSES = ['Todo', 'InProgress', 'Done'] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  Todo: 'To do',
  InProgress: 'In progress',
  Done: 'Done',
};

/** The limits of the task fields, the same as the backend's. */
export const TASK_LIMITS = { titleMaxLength: 200, descriptionMaxLength: 2000 } as const;

export function isTaskStatus(value: unknown): value is TaskStatus {
  return (TASK_STATUSES as readonly unknown[]).includes(value);
}

/** The values a user can set. */
export interface TaskInput {
  title: string;
  description: string | null;
  status: TaskStatus;
  /** `YYYY-MM-DD`; see `task-date.ts`. */
  dueDate: string;
}

export interface Task extends TaskInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface TaskListParams {
  page: number;
  pageSize: number;
  status?: TaskStatus;
}

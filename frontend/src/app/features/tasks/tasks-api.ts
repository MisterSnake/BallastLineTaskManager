import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SKIP_GLOBAL_ERROR } from '../../core/http/http-context-tokens';
import { PagedResult, Task, TaskInput, TaskListParams } from './task.model';

export const TASKS_URL = '/api/tasks';

@Injectable({ providedIn: 'root' })
export class TasksApi {
  private readonly http = inject(HttpClient);

  list({ page, pageSize, status }: TaskListParams): Observable<PagedResult<Task>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);

    if (status) {
      params = params.set('status', status);
    }

    return this.http.get<PagedResult<Task>>(TASKS_URL, { params });
  }

  /** The caller shows the failures itself, because a missing task is not a global error. */
  get(id: string): Observable<Task> {
    return this.http.get<Task>(taskUrl(id), { context: new HttpContext().set(SKIP_GLOBAL_ERROR, true) });
  }

  create(input: TaskInput): Observable<Task> {
    return this.http.post<Task>(TASKS_URL, input);
  }

  update(id: string, input: TaskInput): Observable<Task> {
    return this.http.put<Task>(taskUrl(id), input);
  }

  remove(id: string): Observable<null> {
    return this.http.delete<null>(taskUrl(id));
  }
}

function taskUrl(id: string): string {
  return `${TASKS_URL}/${encodeURIComponent(id)}`;
}

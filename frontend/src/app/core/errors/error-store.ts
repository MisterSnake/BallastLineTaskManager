import { Injectable, signal } from '@angular/core';
import { ApiError } from '../http/api-error';

/** Global error state shown in the app shell. Only the most recent error is kept. */
@Injectable({ providedIn: 'root' })
export class ErrorStore {
  private readonly current = signal<ApiError | null>(null);

  readonly error = this.current.asReadonly();

  report(error: ApiError): void {
    this.current.set(error);
  }

  dismiss(): void {
    this.current.set(null);
  }
}

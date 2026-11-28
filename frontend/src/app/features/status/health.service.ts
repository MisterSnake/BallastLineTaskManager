import { HttpContext, httpResource } from '@angular/common/http';
import { Injectable, Signal, computed } from '@angular/core';
import { ApiError } from '../../core/http/api-error';
import { SKIP_GLOBAL_ERROR } from '../../core/http/http-context-tokens';

export type HealthState = 'loading' | 'healthy' | 'unhealthy' | 'unreachable';

@Injectable({ providedIn: 'root' })
export class HealthService {
  /** Requests the backend health and exposes its progress. Must be called in an injection context. */
  checkHealth(): Signal<HealthState> {
    const health = httpResource<'healthy'>(
      () => ({
        url: '/health',
        // An unhealthy backend is a state this view shows itself, not a global error.
        context: new HttpContext().set(SKIP_GLOBAL_ERROR, true),
      }),
      { parse: parseHealthyReport },
    );

    return computed<HealthState>(() => {
      const error = health.error();

      if (error) {
        return statusOf(error) === 503 ? 'unhealthy' : 'unreachable';
      }

      return health.hasValue() ? health.value() : 'loading';
    });
  }
}

function parseHealthyReport(body: unknown): 'healthy' {
  if ((body as { status?: unknown } | null)?.status !== 'Healthy') {
    throw new Error('The response is not a healthy report.');
  }

  return 'healthy';
}

// For failed requests, httpResource passes on whatever was thrown, here the ApiError of the interceptor,
// even though its error signal is typed as Error.
function statusOf(error: unknown): number | undefined {
  return (error as Partial<ApiError>).status;
}

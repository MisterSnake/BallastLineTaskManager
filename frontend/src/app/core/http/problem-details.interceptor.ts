import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ErrorStore } from '../errors/error-store';
import { ApiError, toApiError } from './api-error';
import { SKIP_GLOBAL_ERROR } from './http-context-tokens';

/**
 * Re-throws every failed call as an {@link ApiError} and reports it to the global error display, except for
 * validation errors, which belong to the calling view, errors of calls whose view shows them itself, and a
 * rejected access token, which ends the session instead.
 */
export const problemDetailsInterceptor: HttpInterceptorFn = (request, next) => {
  const errorStore = inject(ErrorStore);

  return next(request).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }

      const apiError = toApiError(error);

      if (
        !isValidationError(apiError) &&
        !isRejectedToken(apiError, request) &&
        !request.context.get(SKIP_GLOBAL_ERROR)
      ) {
        errorStore.report(apiError);
      }

      return throwError(() => apiError);
    }),
  );
};

function isRejectedToken(error: ApiError, request: HttpRequest<unknown>): boolean {
  return error.status === 401 && request.headers.has('Authorization');
}

function isValidationError(error: ApiError): boolean {
  return error.status === 400 && error.fieldErrors !== undefined;
}

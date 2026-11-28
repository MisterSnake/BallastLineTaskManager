import { HttpErrorResponse } from '@angular/common/http';

/** The one error model for failed backend calls, whatever the server answered. */
export interface ApiError {
  /** The HTTP status code, or 0 when no response was received. */
  status: number;
  title: string;
  detail?: string;
  traceId?: string;
  /** Validation messages keyed by field name. */
  fieldErrors?: Record<string, string[]>;
}

export const UNREACHABLE_ERROR_TITLE = 'The server is unreachable. Check your connection and try again.';
export const GENERIC_ERROR_TITLE = 'Something went wrong while contacting the server.';

/** Converts any failed backend call into an {@link ApiError}. */
export function toApiError(response: HttpErrorResponse): ApiError {
  const { status } = response;

  if (status === 0) {
    return { status, title: UNREACHABLE_ERROR_TITLE };
  }

  const body: unknown = response.error;

  if (!isProblemDetails(body)) {
    return { status, title: GENERIC_ERROR_TITLE };
  }

  const error: ApiError = { status, title: body.title };

  if (typeof body['detail'] === 'string') {
    error.detail = body['detail'];
  }

  if (typeof body['traceId'] === 'string') {
    error.traceId = body['traceId'];
  }

  if (isFieldErrors(body['errors'])) {
    error.fieldErrors = body['errors'];
  }

  return error;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// A title alone is too weak a signal, so the body must also carry a "type" or a numeric "status".
function isProblemDetails(body: unknown): body is Record<string, unknown> & { title: string } {
  return (
    isRecord(body) &&
    typeof body['title'] === 'string' &&
    (typeof body['type'] === 'string' || typeof body['status'] === 'number')
  );
}

function isFieldErrors(value: unknown): value is Record<string, string[]> {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (messages) => Array.isArray(messages) && messages.every((message) => typeof message === 'string'),
    )
  );
}

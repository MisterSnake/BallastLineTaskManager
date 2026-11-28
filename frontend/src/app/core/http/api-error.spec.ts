import { HttpErrorResponse } from '@angular/common/http';
import { GENERIC_ERROR_TITLE, UNREACHABLE_ERROR_TITLE, toApiError } from './api-error';

describe('toApiError', () => {
  it('maps a ProblemDetails 500 with its title, detail and trace id', () => {
    const response = new HttpErrorResponse({
      status: 500,
      error: {
        type: 'about:blank',
        title: 'An unexpected error occurred.',
        status: 500,
        detail: 'Something broke.',
        traceId: '00-abc-def-00',
      },
    });

    expect(toApiError(response)).toEqual({
      status: 500,
      title: 'An unexpected error occurred.',
      detail: 'Something broke.',
      traceId: '00-abc-def-00',
    });
  });

  it('leaves out optional members that the ProblemDetails body does not have', () => {
    const response = new HttpErrorResponse({
      status: 404,
      error: { type: 'about:blank', title: 'Not Found', status: 404 },
    });

    expect(toApiError(response)).toStrictEqual({ status: 404, title: 'Not Found' });
  });

  it('keeps every message of every invalid field of a validation 400', () => {
    const errors = {
      name: ['Name is required.', 'Name is too short.'],
      quantity: ['Quantity must be positive.'],
    };
    const response = new HttpErrorResponse({
      status: 400,
      error: { type: 'about:blank', title: 'Validation failed', status: 400, errors },
    });

    expect(toApiError(response).fieldErrors).toEqual(errors);
  });

  it('maps a network failure to status 0 and an unreachable title', () => {
    const response = new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') });

    expect(toApiError(response)).toStrictEqual({ status: 0, title: UNREACHABLE_ERROR_TITLE });
    expect(UNREACHABLE_ERROR_TITLE.toLowerCase()).toContain('unreachable');
  });

  it.each([
    ['an HTML page', '<html><body>Bad Gateway</body></html>'],
    ['an empty body', null],
    ['unrelated JSON', { message: 'nope' }],
    ['a health report', { status: 'Unhealthy', entries: {} }],
    ['a JSON array', [{ title: 'not a problem' }]],
  ])('normalizes %s to the HTTP status and a generic title', (_, body) => {
    const response = new HttpErrorResponse({ status: 502, error: body });

    expect(toApiError(response)).toStrictEqual({ status: 502, title: GENERIC_ERROR_TITLE });
  });

  it('ignores an errors member that does not map field names to message lists', () => {
    const response = new HttpErrorResponse({
      status: 400,
      error: { title: 'Bad Request', status: 400, errors: ['not', 'a', 'dictionary'] },
    });

    expect(toApiError(response)).toStrictEqual({ status: 400, title: 'Bad Request' });
  });
});

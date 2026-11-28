import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { LOGIN_URL, REGISTER_URL } from './auth-api';
import { AuthStore } from './auth-store';

const ANONYMOUS_URLS: readonly string[] = [LOGIN_URL, REGISTER_URL];

/**
 * Attaches the access token to every backend call except login and sign-up, and ends the session when the
 * backend rejects that token.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const store = inject(AuthStore);
  const token = store.token();

  if (!token || !isBackendUrl(request.url) || ANONYMOUS_URLS.includes(request.url.split('?')[0])) {
    return next(request);
  }

  return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
    catchError((error: unknown) => {
      // The error may already be an ApiError; both shapes have the status. A late answer about an earlier
      // token says nothing about the current session.
      if ((error as { status?: unknown }).status === 401 && store.token() === token) {
        store.end('expired');
      }

      return throwError(() => error);
    }),
  );
};

// The backend is reached through paths on the application's own origin. The token must not leave it.
function isBackendUrl(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//');
}

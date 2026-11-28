import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SKIP_GLOBAL_ERROR } from '../http/http-context-tokens';
import { Session } from './session';

export const LOGIN_URL = '/api/auth/login';
export const REGISTER_URL = '/api/auth/register';

export interface Credentials {
  email: string;
  password: string;
}

export interface Registration extends Credentials {
  displayName: string;
}

/** The anonymous auth endpoints. Their forms show their own errors, so both skip the global error display. */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  login(credentials: Credentials): Observable<Session> {
    return this.http.post<Session>(LOGIN_URL, credentials, { context: ownErrors() });
  }

  /** The answer is the same whether or not the email already had an account. */
  register(registration: Registration): Observable<null> {
    return this.http.post<null>(REGISTER_URL, registration, { context: ownErrors() });
  }
}

function ownErrors(): HttpContext {
  return new HttpContext().set(SKIP_GLOBAL_ERROR, true);
}

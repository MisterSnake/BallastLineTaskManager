import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Session, readSession, writeSession } from './session';

export type SessionEndReason = 'expired' | 'logout';

/** The one source of authentication state, which the whole application reads. */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly router = inject(Router);
  private readonly session = signal<Session | null>(readSession());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly token = computed(() => this.session()?.accessToken ?? null);

  constructor() {
    // Keeps storage and the expiry timer in step with the session, however it changes. Writing a null session
    // also removes an expired or malformed entry found at startup.
    effect((onCleanup) => {
      const session = this.session();
      writeSession(session);

      if (session) {
        const timer = setTimeout(() => this.end('expired'), Date.parse(session.expiresAt) - Date.now());
        onCleanup(() => clearTimeout(timer));
      }
    });
  }

  start(session: Session): void {
    this.session.set(session);
  }

  /** Signs out and shows the login page. Does nothing when already signed out. */
  end(reason: SessionEndReason): void {
    if (!this.session()) {
      return;
    }

    this.session.set(null);
    // The URL being left must not stay in the history, so that "back" does not return to it.
    void this.router.navigate(['/login'], {
      queryParams: reason === 'expired' ? { reason } : {},
      replaceUrl: true,
    });
  }
}

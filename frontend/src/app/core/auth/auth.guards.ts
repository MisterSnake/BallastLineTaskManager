import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthStore } from './auth-store';

/** Lets signed-in users through. Others go to login, which brings them back to what they asked for. */
export const authGuard: CanMatchFn = () => {
  if (inject(AuthStore).isAuthenticated()) {
    return true;
  }

  const router = inject(Router);
  const requested = router.currentNavigation()?.extractedUrl.toString();

  return router.createUrlTree(['/login'], { queryParams: { returnUrl: requested } });
};

/** For the login and sign-up pages, which a signed-in user has no use for. */
export const guestGuard: CanMatchFn = () =>
  !inject(AuthStore).isAuthenticated() || inject(Router).createUrlTree(['/']);

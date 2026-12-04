import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { AuthService, NOT_AUTHORIZED_MESSAGE } from '../services/auth.service';
import { ConfirmationService } from '../services/confirmation.service';

/**
 * Verifies the session with the server on every guarded navigation (as MMU-UI's AuthGuard does).
 * Register it as `canActivateChild`: a plain `canActivate` on the layout route does not rerun when
 * only the child changes (e.g. /home to /dashboard).
 */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const confirmation = inject(ConfirmationService);
  const toLogin = router.createUrlTree(['/login']);

  if (!auth.token) return toLogin;
  // A failed check must also drop the local session. Otherwise /login still sees a token, bounces
  // back to /home, the check fails again, and the browser loops between the two forever.
  const reject = () => {
    auth.clearSession();
    return toLogin;
  };
  return auth.validateSession().pipe(
    switchMap((state) => {
      if (state === 'valid') return of(true);
      if (state === 'invalid') return of(reject());
      // Signed in, but not as a Clinical Specialist: end the session and say why.
      return auth.endSessionOf().pipe(
        map(() => {
          confirmation.alert(NOT_AUTHORIZED_MESSAGE, 'error', 'Access denied');
          return toLogin;
        }),
      );
    }),
    catchError(() => of(reject())),
  );
};

/** Keeps signed-in doctors out of /login. */
export const loginRedirectGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() ? inject(Router).createUrlTree(['/home']) : true;
};

import {
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpResponse,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { EMPTY, catchError, tap, throwError } from 'rxjs';
import { apiErrorMessage, apiErrorTitle, envelopeFailure } from '../error/api-error';
import { ErrorDialogService } from '../error/error-dialog.service';
import { isApiUrl, SKIP_ERROR_DIALOG } from '../http/api-url';
import { SESSION_EXPIRED_CODE } from '../models/api.model';
import { SessionTimeoutService } from '../services/session-timeout.service';

const isEnvelope = (b: unknown): b is { statusCode: number; errorMessage?: string } =>
  !!b && typeof b === 'object' && 'statusCode' in b;

/**
 * Central HTTP outcome handling:
 *  - 401, or HTTP 200 with envelope statusCode 5002  -> session expiry (once), request swallowed
 *  - any other failure of our APIs (HTTP error, or HTTP 200 carrying `success:false` / a failing
 *    statusCode)                                     -> error popup with the server's own message
 *  - the error is still re-thrown, so a page can also show its own state (retry button ...)
 *  - any successful authenticated call               -> restarts the idle-session timer
 *
 * Opt a background call out of the popup with the `X-Skip-Error-Dialog` header.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionTimeoutService);
  const dialog = inject(ErrorDialogService);
  // Login and its concurrent-session companion answer 5002 / 401 as part of normal flow, not as an expired session,
  // and the login screen shows their messages itself.
  const isLogin =
    req.url.includes('userAuthenticate') || req.url.includes('logOutUserFromConcurrentSession');
  const silent = req.headers.has(SKIP_ERROR_DIALOG);
  const popup = isApiUrl(req.url) && !isLogin && !silent;
  if (silent) req = req.clone({ headers: req.headers.delete(SKIP_ERROR_DIALOG) });

  return next(req).pipe(
    tap((event: HttpEvent<unknown>) => {
      if (!(event instanceof HttpResponse)) return;
      if (isEnvelope(event.body) && event.body.statusCode === SESSION_EXPIRED_CODE && !isLogin) {
        session.expire(event.body.errorMessage);
        throw new HttpErrorResponse({ status: 401, url: req.url, error: event.body });
      }
      if (isLogin && isEnvelope(event.body) && event.body.statusCode === 200) {
        session.reset();
      } else if (!isLogin) {
        session.touch();
      }
      const failure = popup ? envelopeFailure(event.body) : null;
      if (failure) dialog.show(failure, 'Request failed');
    }),
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) {
        if (err.status === 401 && !isLogin) {
          session.expire('Unauthorized: your session has expired.');
          return EMPTY; // components never see session-expiry errors
        }
        if (popup) dialog.show(apiErrorMessage(err), apiErrorTitle(err));
      }
      return throwError(() => err);
    }),
  );
};

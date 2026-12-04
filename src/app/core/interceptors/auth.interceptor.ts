import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { SessionStorageService } from 'Common-UI/v2/registrar/services/session-storage.service';
import { environment } from '../../../environments/environment';
import { isApiUrl } from '../http/api-url';
import { AuthService } from '../services/auth.service';

/**
 * Same request headers as MMU-UI's HttpInterceptorService, applied to our own APIs only:
 * `Authorization` (session token), JSON content type (unless FormData), `ServerAuthorization`
 * when a server key is stored, and cookies (`withCredentials`). In dev, also
 * `ngrok-skip-browser-warning` (see `environment.skipNgrokWarning`).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiUrl(req.url)) return next(req);

  const token = inject(AuthService).token;
  const serverKey = inject(SessionStorageService).getItem('serverKey');
  let headers = req.headers;
  if (token) headers = headers.set('Authorization', token);
  if (serverKey) headers = headers.set('ServerAuthorization', serverKey);
  // Lets calls through an ngrok tunnel reach the API instead of its browser-warning page.
  if (environment.skipNgrokWarning) headers = headers.set('ngrok-skip-browser-warning', 'true');
  if (!(req.body instanceof FormData) && !headers.has('Content-Type')) {
    headers = headers.set('Content-Type', 'application/json');
  }
  return next(req.clone({ headers, withCredentials: true }));
};

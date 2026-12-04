import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, switchMap, tap } from 'rxjs';
import { SessionStorageService } from 'Common-UI/v2/registrar/services/session-storage.service';
import { environment } from '../../../environments/environment';
import { encryptPassword } from '../auth/password-crypto';
import { ApiResponse } from '../models/api.model';
import { ClinicalSpecialist, LoginData, LoginOutcome } from '../models/user.model';
import { SKIP_ERROR_DIALOG } from '../http/api-url';

/**
 * Storage layout is MMU-UI's, so every AMRIT front-end reads a session the same way:
 *  - sessionStorage (plain):     `key` (session token), `isAuthenticated`
 *  - SessionStorageService (encrypted): loginDataResponse, userID, userName, username, fullName,
 *    providerServiceMapID - plus `loggedInDoctor`, this app's derived view of the user.
 */
const KEY_TOKEN = 'key';
const KEY_AUTHENTICATED = 'isAuthenticated';
const KEY_USER = 'loggedInDoctor';

/** Exact text the Common-API returns (with statusCode 5002) when the account is already signed in elsewhere. */
export const ALREADY_LOGGED_IN_MESSAGE =
  'You are already logged in,please confirm to logout from other device and login again';
const NO_PRIVILEGE_MESSAGE =
  'Seems you are logged in from somewhere else, Logout from there & try back in.';

/** The only role allowed into this platform. */
export const REQUIRED_ROLE = 'Clinical Specialist';
export const NOT_AUTHORIZED_MESSAGE = 'You are not authorized to access this platform.';

/** Whether the login / session response lists the Clinical Specialist role in its `Previlege` array. */
export function hasRequiredRole(data: Pick<LoginData, 'Previlege'> | null | undefined): boolean {
  const wanted = REQUIRED_ROLE.toLowerCase();
  return (data?.Previlege ?? []).some((p) => p?.Role?.trim().toLowerCase() === wanted);
}

/** Result of the server-side session check. */
export type SessionCheck = 'valid' | 'invalid' | 'forbidden';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(SessionStorageService);
  private readonly api = environment.authApiUrl;

  private readonly _user = signal<ClinicalSpecialist | null>(this.restoreUser());
  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => !!this._user() && !!this.token);

  /** Session token the Common-API issued at login; sent as the `Authorization` header. */
  get token(): string | null {
    try {
      return sessionStorage.getItem(KEY_TOKEN);
    } catch {
      return null;
    }
  }

  /**
   * POST user/userAuthenticate. The password goes out encrypted (see password-crypto.ts).
   * `doLogout` is true on the retry after the user agreed to end their other session.
   */
  login(userName: string, password: string, doLogout = false): Observable<LoginOutcome> {
    return this.http
      .post<ApiResponse<LoginData | null>>(`${this.api}user/userAuthenticate`, {
        userName,
        password: encryptPassword(password),
        doLogout,
      })
      .pipe(
        switchMap((res): Observable<LoginOutcome> => {
          if (res.statusCode === 200) {
            const data = res.data;
            if (data && !hasRequiredRole(data)) {
              // The server already opened a session: end it, keep nothing locally.
              return this.endSessionOf(data.key).pipe(
                map((): LoginOutcome => ({ kind: 'error', message: NOT_AUTHORIZED_MESSAGE })),
              );
            }
            if (data?.previlegeObj?.[0]) {
              return of({ kind: 'ok', user: this.establishSession(data, userName) });
            }
            return of({ kind: 'error', message: NO_PRIVILEGE_MESSAGE });
          }
          if (res.statusCode === 5002 && res.errorMessage === ALREADY_LOGGED_IN_MESSAGE) {
            return of({ kind: 'already-logged-in', message: res.errorMessage });
          }
          return of({ kind: 'error', message: res.errorMessage ?? 'Login failed.' });
        }),
      );
  }

  /** Ends this account's session on the other device (step before retrying login with doLogout). */
  logoutPreviousSession(userName: string): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(`${this.api}user/logOutUserFromConcurrentSession`, {
      userName,
    });
  }

  /** Server-side check used by the route guard (MMU-UI's validateSessionKey). */
  validateSession(): Observable<SessionCheck> {
    return this.http
      .post<ApiResponse<boolean | Pick<LoginData, 'Previlege'>>>(
        `${this.api}user/getLoginResponse`,
        {},
        { headers: { [SKIP_ERROR_DIALOG]: '1' } }, // the guard just redirects to /login when it fails
      )
      .pipe(
        map((res): SessionCheck => {
          if (res.statusCode !== 200 || !res.data) return 'invalid';
          // The response carries the roles; a bare `true` (older servers) has none to check.
          return typeof res.data === 'object' && !hasRequiredRole(res.data) ? 'forbidden' : 'valid';
        }),
      );
  }

  /** Ends the server session of `token` (best effort) and wipes the local one. */
  endSessionOf(token?: string): Observable<unknown> {
    if (token) sessionStorage.setItem(KEY_TOKEN, token);
    return this.http
      .post(`${this.api}user/userLogout`, '', { headers: { [SKIP_ERROR_DIALOG]: '1' } })
      .pipe(
        catchError(() => of(null)),
        finalize(() => this.clearSession()),
      );
  }

  logout(): Observable<unknown> {
    return this.http.post(`${this.api}user/userLogout`, '').pipe(tap(() => this.clearSession()));
  }

  /** Wipes local session state without calling the server (expiry / forced logout). */
  clearSession(): void {
    try {
      sessionStorage.clear();
    } catch {
      /* storage unavailable */
    }
    this.storage.clear();
    this._user.set(null);
  }

  /** Persists a successful login exactly as MMU-UI does, then derives this app's user. */
  private establishSession(data: LoginData, enteredUserName: string): ClinicalSpecialist {
    sessionStorage.setItem(KEY_TOKEN, data.key);
    sessionStorage.setItem(KEY_AUTHENTICATED, String(data.isAuthenticated));
    this.storage.setItem('loginDataResponse', JSON.stringify(data));
    this.storage.setItem('userID', data.userID);
    this.storage.setItem('userName', data.userName);
    this.storage.setItem('username', enteredUserName);
    this.storage.setItem('fullName', data.fullName);
    const first = data.previlegeObj?.[0];
    if (first?.providerServiceMapID !== undefined)
      this.storage.setItem('providerServiceMapID', first.providerServiceMapID);

    const role = first?.roles?.[0];
    const mapping = role?.serviceRoleScreenMappings?.[0]?.providerServiceMapping;
    const user: ClinicalSpecialist = {
      userId: data.userID,
      userName: data.userName,
      fullName: data.fullName,
      specialistType: role?.roleName ?? 'Clinical Specialist',
      mappedLocation:
        mapping?.districtName ??
        first?.districtName ??
        mapping?.stateName ??
        first?.stateName ??
        '',
    };
    this.storage.setItem(KEY_USER, JSON.stringify(user));
    this._user.set(user);
    return user;
  }

  private restoreUser(): ClinicalSpecialist | null {
    try {
      const raw = this.storage.getItem(KEY_USER);
      return raw ? (JSON.parse(raw) as ClinicalSpecialist) : null;
    } catch {
      return null;
    }
  }
}

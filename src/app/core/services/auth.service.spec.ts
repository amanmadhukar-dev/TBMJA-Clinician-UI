import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { decryptPassword } from '../auth/password-crypto.testing';
import { LoginData } from '../models/user.model';
import { ALREADY_LOGGED_IN_MESSAGE, AuthService } from './auth.service';

const loginData = (over: Partial<LoginData> = {}): LoginData => ({
  key: 'tok-123',
  userID: 7,
  userName: 'doctor',
  fullName: 'Dr. Priya Sharma',
  isAuthenticated: true,
  Status: 'Active',
  Previlege: [{ Role: 'Clinical Specialist', Service: 'Stop TB' }],
  previlegeObj: [
    {
      providerServiceMapID: 1,
      roles: [
        {
          roleName: 'Chest Physician',
          serviceRoleScreenMappings: [{ providerServiceMapping: { districtName: 'Pune' } }],
        },
      ],
    },
  ],
  ...over,
});

describe('AuthService (Common-API login flow)', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  const url = (p: string) => `${environment.authApiUrl}${p}`;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('posts the ENCRYPTED password to user/userAuthenticate, never the plain one', () => {
    auth.login('doctor', 'Sample#Pass1').subscribe();
    const req = http.expectOne(url('user/userAuthenticate'));
    expect(req.request.body.userName).toBe('doctor');
    expect(req.request.body.doLogout).toBeFalse();
    expect(req.request.body.password).not.toContain('Sample#Pass1');
    expect(decryptPassword(req.request.body.password)).toBe('Sample#Pass1');
    req.flush({ statusCode: 200, data: loginData() });
  });

  it('stores the session MMU-UI style and derives the user from the privileges', () => {
    let outcome: unknown;
    auth.login('doctor', 'x').subscribe((o) => (outcome = o));
    http.expectOne(url('user/userAuthenticate')).flush({ statusCode: 200, data: loginData() });

    expect(sessionStorage.getItem('key')).toBe('tok-123');
    expect(sessionStorage.getItem('isAuthenticated')).toBe('true');
    expect(auth.token).toBe('tok-123');
    expect(auth.isLoggedIn()).toBeTrue();
    expect(auth.user()).toEqual({
      userId: 7,
      userName: 'doctor',
      fullName: 'Dr. Priya Sharma',
      specialistType: 'Chest Physician',
      mappedLocation: 'Pune',
    });
    expect(outcome).toEqual({ kind: 'ok', user: auth.user()! });
  });

  it('reports "already logged in" (5002 + the known message) as its own outcome', () => {
    let outcome: unknown;
    auth.login('doctor', 'x').subscribe((o) => (outcome = o));
    http
      .expectOne(url('user/userAuthenticate'))
      .flush({ statusCode: 5002, data: null, errorMessage: ALREADY_LOGGED_IN_MESSAGE });
    expect(outcome).toEqual({ kind: 'already-logged-in', message: ALREADY_LOGGED_IN_MESSAGE });
    expect(auth.token).toBeNull();
  });

  it('treats any other failure as an error carrying the backend message', () => {
    let outcome: unknown;
    auth.login('doctor', 'x').subscribe((o) => (outcome = o));
    http
      .expectOne(url('user/userAuthenticate'))
      .flush({ statusCode: 5000, data: null, errorMessage: 'Invalid username or password' });
    expect(outcome).toEqual({ kind: 'error', message: 'Invalid username or password' });
  });

  it('refuses a 200 login that carries no privileges and keeps no session', () => {
    let outcome: { kind: string } | undefined;
    auth.login('doctor', 'x').subscribe((o) => (outcome = o));
    http
      .expectOne(url('user/userAuthenticate'))
      .flush({ statusCode: 200, data: loginData({ previlegeObj: [] }) });
    expect(outcome?.kind).toBe('error');
    expect(auth.token).toBeNull();
  });

  it('falls back to a generic role when the response carries none', () => {
    auth.login('doctor', 'x').subscribe();
    http
      .expectOne(url('user/userAuthenticate'))
      .flush({ statusCode: 200, data: loginData({ previlegeObj: [{ providerServiceMapID: 1 }] }) });
    expect(auth.user()?.specialistType).toBe('Clinical Specialist');
    expect(auth.user()?.mappedLocation).toBe('');
  });

  it('retries with doLogout after ending the other session', () => {
    auth.logoutPreviousSession('doctor').subscribe();
    const out = http.expectOne(url('user/logOutUserFromConcurrentSession'));
    expect(out.request.body).toEqual({ userName: 'doctor' });
    out.flush({ statusCode: 200, data: 'ok' });

    auth.login('doctor', 'x', true).subscribe();
    const req = http.expectOne(url('user/userAuthenticate'));
    expect(req.request.body.doLogout).toBeTrue();
    req.flush({ statusCode: 200, data: loginData() });
    expect(auth.isLoggedIn()).toBeTrue();
  });

  it('validates the session against user/getLoginResponse', () => {
    let ok: string | undefined;
    auth.validateSession().subscribe((v) => (ok = v));
    http
      .expectOne(url('user/getLoginResponse'))
      .flush({ statusCode: 200, data: { Previlege: [{ Role: 'Clinical Specialist' }] } });
    expect(ok).toBe('valid');
  });

  it('flags a session without the Clinical Specialist role as forbidden', () => {
    let ok: string | undefined;
    auth.validateSession().subscribe((v) => (ok = v));
    http
      .expectOne(url('user/getLoginResponse'))
      .flush({ statusCode: 200, data: { Previlege: [{ Role: 'Nurse' }] } });
    expect(ok).toBe('forbidden');
  });

  it('refuses a login without the Clinical Specialist role, ends the session and keeps nothing', () => {
    let outcome: { kind: string; message?: string } | undefined;
    auth.login('doctor', 'x').subscribe((o) => (outcome = o));
    http
      .expectOne(url('user/userAuthenticate'))
      .flush({ statusCode: 200, data: loginData({ Previlege: [{ Role: 'Nurse' }] }) });
    http.expectOne(url('user/userLogout')).flush({ statusCode: 200, data: 'ok' });
    expect(outcome?.kind).toBe('error');
    expect(outcome?.message).toContain('not authorized');
    expect(auth.token).toBeNull();
    expect(auth.isLoggedIn()).toBeFalse();
  });

  it('refuses the login even when the logout call fails', () => {
    let kind: string | undefined;
    auth.login('doctor', 'x').subscribe((o) => (kind = o.kind));
    http
      .expectOne(url('user/userAuthenticate'))
      .flush({ statusCode: 200, data: loginData({ Previlege: [] }) });
    http.expectOne(url('user/userLogout')).error(new ProgressEvent('error'));
    expect(kind).toBe('error');
    expect(auth.token).toBeNull();
  });

  it('logout calls user/userLogout and wipes the local session', () => {
    auth.login('doctor', 'x').subscribe();
    http.expectOne(url('user/userAuthenticate')).flush({ statusCode: 200, data: loginData() });
    expect(auth.isLoggedIn()).toBeTrue();

    auth.logout().subscribe();
    http.expectOne(url('user/userLogout')).flush({ statusCode: 200, data: 'logged out' });
    expect(auth.token).toBeNull();
    expect(auth.user()).toBeNull();
    expect(auth.isLoggedIn()).toBeFalse();
  });
});

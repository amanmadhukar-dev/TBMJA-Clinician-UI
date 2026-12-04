import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    ctrl.verify();
    sessionStorage.clear();
  });

  it('adds Authorization, JSON content type and credentials to our APIs', () => {
    sessionStorage.setItem('key', 'tok-1');
    http.post(`${environment.apiBaseUrl}cases/list`, {}).subscribe();
    const req = ctrl.expectOne(`${environment.apiBaseUrl}cases/list`);
    expect(req.request.headers.get('Authorization')).toBe('tok-1');
    expect(req.request.headers.get('Content-Type')).toBe('application/json');
    expect(req.request.withCredentials).toBeTrue();
    req.flush({});
  });

  it('does the same for the Common-API (login / session endpoints)', () => {
    sessionStorage.setItem('key', 'tok-1');
    http.post(`${environment.authApiUrl}user/getLoginResponse`, {}).subscribe();
    const req = ctrl.expectOne(`${environment.authApiUrl}user/getLoginResponse`);
    expect(req.request.headers.get('Authorization')).toBe('tok-1');
    expect(req.request.withCredentials).toBeTrue();
    req.flush({});
  });

  it('sends no Authorization header before login', () => {
    http.post(`${environment.authApiUrl}user/userAuthenticate`, {}).subscribe();
    const req = ctrl.expectOne(`${environment.authApiUrl}user/userAuthenticate`);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('adds ngrok-skip-browser-warning only when the environment asks for it', () => {
    http.post(`${environment.apiBaseUrl}cases/list`, {}).subscribe();
    const req = ctrl.expectOne(`${environment.apiBaseUrl}cases/list`);
    expect(req.request.headers.get('ngrok-skip-browser-warning')).toBe(
      environment.skipNgrokWarning ? 'true' : null,
    );
    req.flush({});
  });

  it('never leaks the token to other origins', () => {
    sessionStorage.setItem('key', 'tok-1');
    http.get('https://example.org/data.json').subscribe();
    const req = ctrl.expectOne('https://example.org/data.json');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    expect(req.request.withCredentials).toBeFalse();
    req.flush({});
  });
});

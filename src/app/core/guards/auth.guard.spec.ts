import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { authGuard } from './auth.guard';
import { AuthService } from '../services/auth.service';
import { ConfirmationService } from '../services/confirmation.service';

describe('authGuard', () => {
  const alert = jasmine.createSpy('alert');
  const run = (auth: Partial<AuthService>) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: ConfirmationService, useValue: { alert } },
      ],
    });
    return TestBed.runInInjectionContext(() => authGuard({} as never, {} as never));
  };
  const path = (t: unknown) => TestBed.inject(Router).serializeUrl(t as UrlTree);

  it('redirects to /login without a token (no server call)', () => {
    const validateSession = jasmine.createSpy();
    expect(path(run({ token: null, validateSession }))).toBe('/login');
    expect(validateSession).not.toHaveBeenCalled();
  });

  it('allows navigation when the server confirms the session', (done) => {
    (
      run({ token: 't', validateSession: () => of('valid' as const) }) as Observable<unknown>
    ).subscribe((r) => {
      expect(r).toBeTrue();
      done();
    });
  });

  it('redirects to /login and clears the session when the check errors (e.g. CORS / server down)', (done) => {
    const clearSession = jasmine.createSpy('clearSession');
    (
      run({
        token: 't',
        validateSession: () => throwError(() => new Error('x')),
        clearSession,
      }) as Observable<unknown>
    ).subscribe((r) => {
      expect(path(r)).toBe('/login');
      expect(clearSession).toHaveBeenCalled(); // otherwise /login bounces back to /home: a loop
      done();
    });
  });

  it('clears the session when the server says it is no longer valid', (done) => {
    const clearSession = jasmine.createSpy('clearSession');
    (
      run({
        token: 't',
        validateSession: () => of('invalid' as const),
        clearSession,
      }) as Observable<unknown>
    ).subscribe((r) => {
      expect(path(r)).toBe('/login');
      expect(clearSession).toHaveBeenCalled();
      done();
    });
  });

  it('ends the session, shows a popup and goes to /login without the Clinical Specialist role', (done) => {
    const endSessionOf = jasmine.createSpy('endSessionOf').and.returnValue(of(null));
    (
      run({
        token: 't',
        validateSession: () => of('forbidden' as const),
        endSessionOf,
      }) as Observable<unknown>
    ).subscribe((r) => {
      expect(path(r)).toBe('/login');
      expect(endSessionOf).toHaveBeenCalled();
      expect(alert).toHaveBeenCalledWith(
        jasmine.stringMatching(/not authorized/),
        'error',
        'Access denied',
      );
      done();
    });
  });
});

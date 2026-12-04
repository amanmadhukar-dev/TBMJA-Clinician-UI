import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { ErrorDialogService } from '../error/error-dialog.service';
import { SKIP_ERROR_DIALOG } from '../http/api-url';
import { SessionTimeoutService } from '../services/session-timeout.service';
import { errorInterceptor } from './error.interceptor';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  const session = jasmine.createSpyObj<SessionTimeoutService>('SessionTimeoutService', [
    'expire',
    'touch',
    'reset',
  ]);
  const dialog = jasmine.createSpyObj<ErrorDialogService>('ErrorDialogService', ['show']);
  const api = (p: string) => `${environment.apiBaseUrl}${p}`;

  beforeEach(() => {
    session.expire.calls.reset();
    session.touch.calls.reset();
    dialog.show.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: SessionTimeoutService, useValue: session },
        { provide: ErrorDialogService, useValue: dialog },
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });

  afterEach(() => ctrl.verify());

  describe('session expiry', () => {
    it('expires the session on HTTP 401 and swallows the error (no popup)', () => {
      const next = jasmine.createSpy('next');
      const err = jasmine.createSpy('err');
      http.get(api('patients')).subscribe({ next, error: err });
      ctrl.expectOne(api('patients')).flush('', { status: 401, statusText: 'Unauthorized' });
      expect(session.expire).toHaveBeenCalledTimes(1);
      expect(next).not.toHaveBeenCalled();
      expect(err).not.toHaveBeenCalled();
      expect(dialog.show).not.toHaveBeenCalled();
    });

    it('expires the session on envelope statusCode 5002 (HTTP 200)', () => {
      http.get(api('patients')).subscribe({ error: () => undefined });
      ctrl.expectOne(api('patients')).flush({ statusCode: 5002, errorMessage: 'gone' });
      expect(session.expire).toHaveBeenCalledWith('gone');
      expect(dialog.show).not.toHaveBeenCalled();
    });

    it('does not treat a failed login (401) as session expiry or pop up', () => {
      const err = jasmine.createSpy('err');
      http.post(api('user/userAuthenticate'), {}).subscribe({ error: err });
      ctrl
        .expectOne(api('user/userAuthenticate'))
        .flush('', { status: 401, statusText: 'Unauthorized' });
      expect(session.expire).not.toHaveBeenCalled();
      expect(dialog.show).not.toHaveBeenCalled(); // the login screen shows its own message
      expect(err).toHaveBeenCalled();
    });
  });

  describe('error popup', () => {
    it("shows the server's own message for a 404 (the real Clinical Assessment body)", () => {
      const err = jasmine.createSpy('err');
      http.get(api('clinicalAssessment/case/2007/beneficiary')).subscribe({ error: err });
      ctrl.expectOne(api('clinicalAssessment/case/2007/beneficiary')).flush(
        {
          success: false,
          status: 404,
          error: 'Not Found',
          message: 'Case not found.',
          path: '/clinicalAssessment/case/2007/beneficiary',
        },
        { status: 404, statusText: 'Not Found' },
      );
      expect(dialog.show).toHaveBeenCalledOnceWith('Case not found.', 'Not found');
      expect(err).toHaveBeenCalled(); // pages still get the error for their own retry UI
    });

    it('falls back to a plain-language message when the server sends none', () => {
      http.get(api('x')).subscribe({ error: () => undefined });
      ctrl.expectOne(api('x')).flush('', { status: 500, statusText: 'Server Error' });
      expect(dialog.show).toHaveBeenCalledOnceWith(
        'Something went wrong on the server. Please try again.',
        'Server error',
      );
    });

    it('explains a network failure', () => {
      http.get(api('x')).subscribe({ error: () => undefined });
      ctrl.expectOne(api('x')).error(new ProgressEvent('error'));
      expect(dialog.show.calls.mostRecent().args[0]).toContain('Cannot reach the server');
    });

    it('shows a failure reported inside an HTTP 200 (success: false)', () => {
      http.get(api('x')).subscribe();
      ctrl
        .expectOne(api('x'))
        .flush({ success: false, message: 'Case is locked by another doctor.' });
      expect(dialog.show).toHaveBeenCalledOnceWith(
        'Case is locked by another doctor.',
        'Request failed',
      );
    });

    it('shows a Common-API style failure (statusCode != 200)', () => {
      http.get(api('x')).subscribe();
      ctrl.expectOne(api('x')).flush({ statusCode: 5000, errorMessage: 'Invalid request' });
      expect(dialog.show).toHaveBeenCalledOnceWith('Invalid request', 'Request failed');
    });

    it('stays quiet for a successful call', () => {
      http.get(api('x')).subscribe();
      ctrl.expectOne(api('x')).flush({ success: true, message: 'Success', data: [] });
      expect(dialog.show).not.toHaveBeenCalled();
    });

    it('stays quiet when the call opts out, and strips the opt-out header', () => {
      http
        .get(api('x'), { headers: { [SKIP_ERROR_DIALOG]: '1' } })
        .subscribe({ error: () => undefined });
      const req = ctrl.expectOne(api('x'));
      expect(req.request.headers.has(SKIP_ERROR_DIALOG)).toBeFalse();
      req.flush('', { status: 500, statusText: 'Server Error' });
      expect(dialog.show).not.toHaveBeenCalled();
    });

    it('ignores failures of requests that are not ours', () => {
      http.get('https://example.org/x').subscribe({ error: () => undefined });
      ctrl
        .expectOne('https://example.org/x')
        .flush('', { status: 500, statusText: 'Server Error' });
      expect(dialog.show).not.toHaveBeenCalled();
    });
  });

  it('restarts the idle timer after a successful call', () => {
    http.get(api('x')).subscribe();
    ctrl.expectOne(api('x')).flush({ statusCode: 200, data: [] });
    expect(session.touch).toHaveBeenCalled();
  });
});

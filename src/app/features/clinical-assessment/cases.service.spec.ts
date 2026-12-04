import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AssessmentPayload } from '../../core/models/case.model';
import { CasesService } from './cases.service';

describe('CasesService.counts', () => {
  let service: CasesService;
  let http: HttpTestingController;
  const url = `${environment.apiBaseUrl}clinicalAssessment/counts`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CasesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('GETs clinicalAssessment/counts and unwraps the data (the real `success` envelope)', () => {
    const data = {
      total: 57,
      pending: 57,
      pendingInitial: 57,
      pendingReReview: 0,
      reReviewWithNewEvidence: 0,
      inReview: 0,
      completed: 0,
    };
    let got: unknown;
    service.counts(false).subscribe((c) => (got = c));
    const req = http.expectOne((r) => r.url === url);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('aiInvalidCxr')).toBe('false');
    req.flush({ success: true, message: 'Success', data, timestamp: '2026-11-27T10:32:39Z' });
    expect(got).toEqual(data);
  });

  it('sends aiInvalidCxr=true for the CXR counts', () => {
    service.counts(true).subscribe();
    const req = http.expectOne((r) => r.url === url);
    expect(req.request.params.get('aiInvalidCxr')).toBe('true');
    req.flush({ success: true, message: 'Success', data: {} });
  });

  it('also accepts the statusCode-style envelope', () => {
    let got: unknown;
    service.counts(false).subscribe((c) => (got = c));
    http
      .expectOne((r) => r.url === url)
      .flush({ statusCode: 200, message: 'Success', data: { total: 1 } });
    expect(got).toEqual({ total: 1 } as never);
  });

  it('fails on success:false and surfaces the message', () => {
    let error: Error | undefined;
    service.counts(false).subscribe({ error: (e) => (error = e) });
    http
      .expectOne((r) => r.url === url)
      .flush({ success: false, message: 'Counts unavailable', data: null });
    expect(error?.message).toBe('Counts unavailable');
  });

  it('surfaces the API `message` when the call fails with a business code', () => {
    let error: Error | undefined;
    service.counts(false).subscribe({ error: (e) => (error = e) });
    http
      .expectOne((r) => r.url === url)
      .flush({ statusCode: 5000, message: 'Counts unavailable', data: null });
    expect(error?.message).toBe('Counts unavailable');
  });

  describe('listCases', () => {
    const listUrl = `${environment.apiBaseUrl}clinicalAssessment/list`;

    it('POSTs the filter / sort / paging body and unwraps data', () => {
      const body = {
        tab: 'PENDING',
        type: 'INITIAL',
        sort: 'DATE_LISTED_OLDEST',
        vanID: null,
        aiInvalidCxr: false,
        search: null,
        page: 0,
        size: 20,
      } as const;
      let got: unknown;
      service.listCases(body).subscribe((p) => (got = p));
      const req = http.expectOne(listUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(body);
      const data = { cases: [], page: 0, size: 20, total: 57 };
      req.flush({ success: true, message: 'Success', data, timestamp: 't' });
      expect(got).toEqual(data);
    });
  });

  describe('get (beneficiary page)', () => {
    const base = `${environment.apiBaseUrl}clinicalAssessment/case/54`;
    const detail = {
      caseID: 54,
      profile: {
        benRegID: 1,
        beneficiaryID: 2,
        fullName: 'ASHA TEST PATIENT',
        otherPhones: [],
        gender: 'FEMALE',
        age: 28,
      },
      screenings: [],
      generalExaminations: [],
      vitals: [],
      anthropometry: [],
      opdVisits: [],
      opdNotes: [],
      appTests: [],
      deviceOrders: [],
      tbSuspected: [],
    };
    const saved = {
      draft: {
        assessmentID: 12,
        visitNo: null,
        draft: true,
        assessmentDate: '2026-11-27',
        doctorUserID: 2541,
        doctorName: 'chetan03',
        specialistType: 'MEDICAL_OFFICER',
        cxrAvailable: true,
        cxrQualityAdequate: true,
        cxrInterpretation: 'Right upper zone opacity',
        clinicalNotes: 'Cough for 3 weeks',
        outcome: null,
        adviceNaat: false,
        adviceRepeatCxr: false,
        adviceReferHigherCentre: false,
        adviceOtherInvestigations: false,
        otherInvestigationDetails: null,
        remarks: null,
        resultingStatus: null,
        submittedAt: null,
        lastSavedAt: '2026-11-27T18:20:00',
      },
      draftEditable: true,
    };
    interface Got {
      draft?: { notes: string };
      draftEditable: boolean;
      listedOn: string;
      status: string;
    }

    it('combines /beneficiary and /assessments (draft) and takes draftEditable from /beneficiary, with what the list handed over', () => {
      let got: Got | undefined;
      service
        .get('54', { status: 'PENDING_INITIAL', listedOn: '2026-11-26T17:19:41' })
        .subscribe((c) => (got = c as unknown as Got));
      http
        .expectOne(`${base}/beneficiary`)
        .flush({ success: true, message: 'Success', data: { ...detail, draftEditable: true } });
      const a = http.expectOne(`${base}/assessments`);
      expect(a.request.method).toBe('GET');
      a.flush({ success: true, message: 'Success', data: saved });
      expect(got).toEqual(
        jasmine.objectContaining({
          draftEditable: true,
          listedOn: '2026-11-26T17:19:41',
          status: 'pending',
        }),
      );
      expect(got!.draft!.notes).toBe('Cough for 3 weeks');
    });

    it('beneficiary carries no visitCode by default; assessments waits for it and uses the visitCode it returns', () => {
      service.get('54').subscribe();
      const first = http.expectOne((r) => r.url === `${base}/beneficiary`);
      expect(first.request.params.has('visitCode')).toBeFalse();
      http.expectNone((r) => r.url === `${base}/assessments`); // not before the beneficiary resolves
      first.flush({ success: true, message: 'ok', data: { ...detail, visitCode: 9050471001 } });
      const ass = http.expectOne((r) => r.url === `${base}/assessments`);
      expect(ass.request.params.get('visitCode')).toBe('9050471001');
      ass.flush({ success: true, message: 'ok', data: [] });
    });

    it('a picked visit goes to both calls', () => {
      service.get('54', {}, 111).subscribe();
      const ben = http.expectOne((r) => r.url === `${base}/beneficiary`);
      expect(ben.request.params.get('visitCode')).toBe('111');
      ben.flush({ success: true, message: 'ok', data: { ...detail, visitCode: 111 } });
      const ass = http.expectOne((r) => r.url === `${base}/assessments`);
      expect(ass.request.params.get('visitCode')).toBe('111');
      ass.flush({ success: true, message: 'ok', data: [] });
    });

    it('the assessments call is silent; when it fails the page still opens, editable as the beneficiary call says', () => {
      let got: Got | undefined;
      service
        .get('54', {
          status: 'PENDING_INITIAL',
          inReview: { byDoctor: 'me', mine: true, lockedUntil: null },
        })
        .subscribe((c) => (got = c as unknown as Got));
      http
        .expectOne(`${base}/beneficiary`)
        .flush({ success: true, message: 'Success', data: { ...detail, draftEditable: true } });
      const a = http.expectOne(`${base}/assessments`);
      expect(a.request.headers.has('X-Skip-Error-Dialog')).toBeTrue();
      a.flush('', { status: 404, statusText: 'Not Found' });
      expect(got).toEqual(jasmine.objectContaining({ draftEditable: true }));
      expect(got!.draft).toBeUndefined();
    });

    it('is read-only when the beneficiary response has no draftEditable', () => {
      let got: Got | undefined;
      service
        .get('54', { status: 'PENDING_INITIAL' })
        .subscribe((c) => (got = c as unknown as Got));
      http
        .expectOne(`${base}/beneficiary`)
        .flush({ success: true, message: 'Success', data: detail });
      http.expectOne(`${base}/assessments`).flush('', { status: 404, statusText: 'Not Found' });
      expect(got!.draftEditable).toBeFalse();
    });

    it('fails when the beneficiary call fails', () => {
      let error: unknown;
      service.get('54').subscribe({ error: (e) => (error = e) });
      http
        .expectOne(`${base}/beneficiary`)
        .flush(
          { success: false, message: 'Case not found.' },
          { status: 404, statusText: 'Not Found' },
        );
      http.expectNone(`${base}/assessments`); // never asked: it needs the beneficiary's visitCode
      expect(error).toBeTruthy();
    });
  });

  describe('documentLink', () => {
    it('GETs case/{caseID}/documents/{documentID} silently and unwraps the link', () => {
      let got: unknown;
      service.documentLink('7', 132).subscribe((r) => (got = r));
      const req = http.expectOne(
        `${environment.apiBaseUrl}clinicalAssessment/case/7/documents/132`,
      );
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.has('X-Skip-Error-Dialog')).toBeTrue();
      const data = { documentID: 132, downloadUrl: 'https://s3/x.png', expiresInSeconds: 300 };
      req.flush({ success: true, message: 'Success', data });
      expect(got).toEqual(data);
    });
  });

  describe('the marks travel inside the assessment draft / submit body as cxrAnnotations', () => {
    const draftUrl = `${environment.apiBaseUrl}clinicalAssessment/case/7/assessment/draft`;
    const submitUrl = `${environment.apiBaseUrl}clinicalAssessment/case/7/assessment/submit`;
    const form: AssessmentPayload = {
      assessmentDate: '2026-11-27',
      cxrQualityAdequate: true,
      interpretationOptions: [],
      interpretationText: '',
      notes: '',
      outcome: null,
      advice: [],
      otherInvestigationDetails: '',
      remarks: '',
    };
    const mark = {
      id: 'm1',
      tool: 'RectangleROI',
      comment: 'opacity',
      author: 'Dr X',
      updatedAt: '2026-12-01T10:00:00Z',
      shape: { data: {} },
    };
    const images = [
      { documentID: 132, documentType: 'XRAY_CHEST', format: 'PNG' as const, annotations: [mark] },
      { documentID: 140, documentType: 'XRAY_CHEST', format: 'DICOM' as const, annotations: [] },
    ];

    it('draft: one entry per changed image - imageID, dicom / note null, and id / tool / comment / shape of each mark', () => {
      service.saveDraft('7', form, 9050471001, images).subscribe();
      const req = http.expectOne(draftUrl);
      expect(req.request.body.visitCode).toBe(9050471001);
      expect(req.request.body.cxrAnnotations).toEqual([
        {
          imageID: 132,
          dicom: null,
          note: null,
          annotations: [
            { id: 'm1', tool: 'RectangleROI', comment: 'opacity', shape: { data: {} } },
          ],
        },
        { imageID: 140, dicom: null, note: null, annotations: [] },
      ]);
      req.flush({ success: true, message: 'ok', data: null });
    });

    it('submit carries them the same way', () => {
      service.submitAssessment('7', form, 9050471001, images).subscribe();
      const req = http.expectOne(submitUrl);
      expect(req.request.body.cxrAnnotations.map((c: { imageID: number }) => c.imageID)).toEqual([
        132, 140,
      ]);
      req.flush({ success: true, message: 'ok', data: { caseID: 7 } });
    });

    it('without changed marks the body has no cxrAnnotations', () => {
      service.saveDraft('7', form, 9050471001).subscribe();
      const req = http.expectOne(draftUrl);
      expect('cxrAnnotations' in req.request.body).toBeFalse();
      req.flush({ success: true, message: 'ok', data: null });
    });
  });

  describe('markInReview', () => {
    it('POSTs clinicalAssessment/case/{caseID}/review', () => {
      let got: unknown;
      service.markInReview('54').subscribe((r) => (got = r));
      const req = http.expectOne(`${environment.apiBaseUrl}clinicalAssessment/case/54/review`);
      expect(req.request.method).toBe('POST');
      req.flush({ success: true, message: 'Success', data: { draftEditable: true } });
      expect(got).toEqual({ draftEditable: true });
    });

    it('fails when the server says success: false', () => {
      let error: Error | undefined;
      service.markInReview('54').subscribe({ error: (e) => (error = e) });
      http
        .expectOne(`${environment.apiBaseUrl}clinicalAssessment/case/54/review`)
        .flush({ success: false, message: 'Already in review by Dr. A', data: null });
      expect(error?.message).toBe('Already in review by Dr. A');
    });
  });

  describe('assessment draft + submit', () => {
    const draftUrl = `${environment.apiBaseUrl}clinicalAssessment/case/54/assessment/draft`;
    const submitUrl = `${environment.apiBaseUrl}clinicalAssessment/case/54/assessment/submit`;
    const form: AssessmentPayload = {
      assessmentDate: '2026-11-27',
      cxrQualityAdequate: true,
      interpretationOptions: [],
      interpretationText: 'Right upper zone opacity',
      notes: 'Cough for 3 weeks',
      outcome: null,
      advice: [],
      otherInvestigationDetails: '',
      remarks: '',
    };

    it('saveDraft POSTs the draft body (the documented sample) and is silent on failure', () => {
      service.saveDraft('54', form, 9050471001).subscribe();
      const req = http.expectOne(draftUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        visitCode: 9050471001,
        assessmentDate: '2026-11-27',
        cxrQualityAdequate: true,
        cxrInterpretation: 'Right upper zone opacity',
        clinicalNotes: 'Cough for 3 weeks',
      });
      expect(req.request.headers.has('X-Skip-Error-Dialog')).toBeTrue();
      req.flush({ statusCode: 200, message: 'Draft saved', data: { caseID: 54 } });
    });

    it('saveDraft fails on a business error so the form can say why', () => {
      let error: Error | undefined;
      service.saveDraft('54', form, 9050471001).subscribe({ error: (e) => (error = e) });
      http.expectOne(draftUrl).flush({ statusCode: 4000, message: 'Case already submitted' });
      expect(error?.message).toBe('Case already submitted');
    });

    it('submitAssessment POSTs the submit body and returns the result with the server message', () => {
      let got: unknown;
      service
        .submitAssessment(
          '54',
          {
            ...form,
            interpretationText: 'Hazy shadow, not clear',
            notes: 'Symptoms present but X-ray not conclusive',
            outcome: 'inconclusive',
            advice: ['naat', 'other'],
            otherInvestigationDetails: 'CBC and ESR',
          },
          9050471001,
        )
        .subscribe((r) => (got = r));
      const req = http.expectOne(submitUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.headers.has('X-Skip-Error-Dialog')).toBeFalse(); // failures DO pop up
      expect(req.request.body).toEqual({
        visitCode: 9050471001,
        assessmentDate: '2026-11-27',
        cxrQualityAdequate: true,
        cxrInterpretation: 'Hazy shadow, not clear',
        clinicalNotes: 'Symptoms present but X-ray not conclusive',
        outcome: 'INCONCLUSIVE',
        advice: ['NAAT', 'OTHER_INVESTIGATIONS'],
        otherInvestigationDetails: 'CBC and ESR',
      });
      req.flush({
        statusCode: 200,
        message: 'Assessment submitted',
        data: {
          caseID: 54,
          assessmentID: 12,
          visitNo: 1,
          status: 'PENDING_RE_REVIEW',
          retestRequests: ['NAAT'],
        },
      });
      expect(got).toEqual({
        caseID: 54,
        assessmentID: 12,
        visitNo: 1,
        status: 'PENDING_RE_REVIEW',
        retestRequests: ['NAAT'],
        message: 'Assessment submitted',
      });
    });

    it('submitAssessment adds xrayExternalOrderID only when given (submit only, never the draft)', () => {
      service.submitAssessment('54', form, 9050471001, [], 'SEED-35130-XRAY-C').subscribe();
      expect(http.expectOne(submitUrl).request.body.xrayExternalOrderID).toBe('SEED-35130-XRAY-C');
      service.saveDraft('54', form, 9050471001).subscribe();
      expect(http.expectOne(draftUrl).request.body.xrayExternalOrderID).toBeUndefined();
    });

    it('submitAssessment sends only remarks when the CXR quality is not adequate', () => {
      service
        .submitAssessment(
          '54',
          { ...form, cxrQualityAdequate: false, remarks: 'Image blurred' },
          9050471001,
        )
        .subscribe();
      const req = http.expectOne(submitUrl);
      expect(req.request.body).toEqual({
        visitCode: 9050471001,
        assessmentDate: '2026-11-27',
        cxrQualityAdequate: false,
        remarks: 'Image blurred',
      });
      req.flush({
        statusCode: 200,
        data: {
          caseID: 54,
          assessmentID: 1,
          visitNo: 1,
          status: 'PENDING_RE_REVIEW',
          retestRequests: [],
        },
      });
    });
  });
});

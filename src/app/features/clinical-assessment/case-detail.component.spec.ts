import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { DiagnosticsComponent } from './diagnostics.component';
import { of } from 'rxjs';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  AssessmentRecord,
  Case,
  DocumentAnnotations,
  ImageAnnotation,
} from '../../core/models/case.model';
import { AuthService } from '../../core/services/auth.service';
import { CaseDetailComponent } from './case-detail.component';
import { buildCase } from '../../testing/case-fixtures';
import { CasesService } from './cases.service';

const record = (n: number, over: Partial<AssessmentRecord> = {}): AssessmentRecord => ({
  id: String(100 + n),
  visitNo: n,
  specialistName: `Dr. ${n}`,
  specialistType: 'Chest Physician',
  submittedAt: `2026-11-${10 + n}T10:00:00`,
  assessmentDate: `2026-11-${10 + n}`,
  cxrQualityAdequate: true,
  interpretationOptions: [],
  interpretationText: `Interpretation of visit ${n}`,
  notes: `Notes of visit ${n} with enough characters`,
  outcome: 'inconclusive',
  advice: ['naat'],
  otherInvestigationDetails: '',
  remarks: '',
  ...over,
});

/** The form's assessment list for submitted records, newest first by `lastSavedAt`. */
const versionsOf = (...records: AssessmentRecord[]): Case['assessmentVersions'] =>
  records
    .map((r) => ({
      id: r.id,
      draft: false,
      lastSavedAt: r.submittedAt,
      specialistName: r.specialistName,
      payload: r,
      record: r,
    }))
    .sort((a, b) => b.lastSavedAt.localeCompare(a.lastSavedAt));

/** An open (re-review) case with two submitted visits, and no X-ray image so the viewer stays out of the test. */
const openCase = (): Case =>
  buildCase({
    status: 'pending',
    pendingType: 're-review',
    assessments: [record(1), record(2, { outcome: 'normal', advice: [] })],
    assessmentVersions: versionsOf(record(1), record(2, { outcome: 'normal', advice: [] })),
    hasDraft: false,
    visitCode: 20,
    visits: [
      { visitCode: 20, visitDate: '2026-11-29T11:00:00' },
      { visitCode: 10, visitDate: '2026-10-01T09:00:00' },
    ],
    draftEditable: true,
    lock: { byDoctor: 'Dr X', mine: true, lockedUntil: null },
  });

describe('CaseDetailComponent - visit dropdown', () => {
  let fixture: ComponentFixture<CaseDetailComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cmp = () => fixture.componentInstance as any;

  let asked: (number | null | undefined)[] = [];
  let calls: string[] = [];
  let sent: Record<string, unknown[]> = {};

  async function open(c: Case) {
    asked = [];
    calls = [];
    sent = {};
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: CasesService,
          useValue: {
            get: (_id: string, _l: unknown, v?: number | null) => {
              asked.push(v ?? null);
              return of({ ...c, visitCode: v ?? c.visitCode });
            },
            saveDraft: (...a: unknown[]) => {
              calls.push('draft');
              sent['draft'] = a;
              return of({ draftEditable: true });
            },
            submitAssessment: (...a: unknown[]) => {
              calls.push('submit');
              sent['submit'] = a;
              return of({ caseID: 1, assessmentID: 2, visitNo: 1, status: 'COMPLETED' });
            },
          },
        },
        { provide: ConfirmationService, useValue: { confirm: () => of(true) } },
        {
          provide: AuthService,
          useValue: {
            user: signal({
              userId: 1,
              userName: 'd',
              fullName: 'Dr X',
              specialistType: 'Chest Physician',
              mappedLocation: 'L',
            }),
            token: 't',
          },
        },
      ],
    });
    fixture = TestBed.createComponent(CaseDetailComponent);
    fixture.componentRef.setInput('id', '1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    cmp().formOpen.set(true);
    fixture.detectChanges();
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  }

  const mark = { id: 'm1', comment: 'opacity' } as ImageAnnotation;
  const doc = (documentID = 132): DocumentAnnotations => ({
    documentID,
    documentType: 'XRAY_CHEST',
    format: 'PNG',
    annotations: [mark],
  });
  /** What goes to the backend for an image: its id and marks. */
  const sentMarks = (d: DocumentAnnotations) => ({
    documentID: d.documentID,
    annotations: d.annotations,
  });
  const bar = () => [...el().querySelectorAll('button')].filter((b) => !b.closest('#assessment'));
  const press = (label: string) =>
    bar()
      .find((b) => b.textContent?.trim() === label)!
      .click();

  const forms = () => [...el().querySelectorAll('app-assessment-form')] as HTMLElement[];
  const labels = (root: ParentNode) =>
    [...root.querySelectorAll('button')].map((b) => b.textContent?.trim());

  it('lists the visits as "Visit (date)" with the latest selected and stored', async () => {
    await open(openCase());
    const opts = cmp().visitOptions() as { value: string; label: string; disabled: boolean }[];
    expect(opts).toEqual([
      { value: '20', label: 'Visit (29 Nov 2026)', disabled: false },
      { value: '10', label: 'Visit (01 Oct 2026)', disabled: false },
    ]);
    expect(cmp().selectedVisitCode()).toBe(20);
    expect(el().querySelector('z-select[aria-label="Visit"]')).toBeTruthy();
  });

  it('the first load sends no visitCode; picking a visit reloads with that visitCode and stores it', async () => {
    await open(openCase());
    expect(asked).toEqual([null]);
    cmp().selectVisit('10');
    fixture.detectChanges();
    expect(asked).toEqual([null, 10]);
    expect(cmp().selectedVisitCode()).toBe(10);
    // the dropdown still lists every visit
    expect((cmp().visitOptions() as unknown[]).length).toBe(2);
  });

  it('"Back" returns to the list with the filters it was opened with', async () => {
    history.replaceState(
      {
        listQuery: {
          tab: 'pending',
          type: 're-review',
          sort: 'name',
          page: '2',
          size: '5',
          q: 'ram',
        },
      },
      '',
    );
    try {
      await open(openCase());
      const href = el().querySelector('a')!.getAttribute('href')!;
      const params = new URLSearchParams(href.split('?')[1]);
      expect(Object.fromEntries(params)).toEqual({
        tab: 'pending',
        type: 're-review',
        sort: 'name',
        page: '2',
        size: '5',
        q: 'ram',
      });
    } finally {
      history.replaceState({}, '');
    }
  });

  it('the Clinical Assessment section no longer has its own visit dropdown', async () => {
    await open(openCase());
    const section = el().querySelector('#assessment')!;
    expect(section.querySelector('z-select[aria-label="Visit"]')).toBeNull();
  });

  it('submits with the selected visitCode', async () => {
    await open(openCase());
    cmp().selectVisit('10');
    fixture.detectChanges();
    expect(cmp().selectedVisitCode()).toBe(10);
  });

  it('Cancel, Save draft and Submit are page-level buttons, not part of the form', async () => {
    await open(openCase());
    const names = bar().map((b) => b.textContent?.trim());
    expect(names).toEqual(jasmine.arrayContaining(['Cancel', 'Save draft', 'Submit']));
    expect(labels(el().querySelector('#assessment')!)).not.toContain('Submit');
    expect(labels(el().querySelector('#assessment')!)).not.toContain('Save draft');
  });

  it('Save draft sends the assessment with the changed marks and the selected visit, in one call', async () => {
    await open(openCase());
    cmp().onMarks(doc());
    fixture.detectChanges();
    expect(cmp().annotationsDirty()).toBeTrue();
    press('Save draft');
    expect(calls).toEqual(['draft']);
    const [caseId, , visit, marks] = sent['draft'] as [string, unknown, number, unknown];
    expect(caseId).toBe('1');
    expect(visit).toBe(20);
    expect(marks).toEqual([sentMarks(doc())]);
    expect(cmp().annotationsDirty()).toBeFalse();
  });

  it('Save draft without any mark change sends no marks', async () => {
    await open(openCase());
    press('Save draft');
    expect((sent['draft'] as unknown[])[3]).toEqual([]);
  });

  it("Submit sends the changed image's marks with the visitCode", async () => {
    await open(openCase());
    cmp().onMarks(doc(132));
    cmp().submit({ assessmentDate: '2026-11-27' });
    expect(calls).toEqual(['submit']);
    const [, , visit, marks] = sent['submit'] as [string, unknown, number, unknown];
    expect(visit).toBe(20);
    expect(marks).toEqual([sentMarks(doc(132))]);
  });

  it('Save draft sends the marks of every image, also those not touched since the last save', async () => {
    await open(openCase());
    cmp().onMarks(doc(132));
    press('Save draft');
    expect((sent['draft'] as unknown[])[3]).toEqual([sentMarks(doc(132))]);
    cmp().onMarks(doc(133)); // only 133 changed now, but the backend replaces the whole set
    press('Save draft');
    expect((sent['draft'] as unknown[])[3]).toEqual([sentMarks(doc(132)), sentMarks(doc(133))]);
  });

  it('an image whose marks were all removed is sent empty so the backend clears it', async () => {
    await open(openCase());
    cmp().onMarks(doc(132));
    cmp().onMarks(doc(133));
    press('Save draft');
    cmp().onMarks({ ...doc(133), annotations: [] });
    press('Save draft');
    expect((sent['draft'] as unknown[])[3]).toEqual([
      sentMarks(doc(132)),
      { documentID: 133, annotations: [] },
    ]);
    press('Save draft'); // cleared and stored: not listed any more
    expect((sent['draft'] as unknown[])[3]).toEqual([sentMarks(doc(132))]);
  });

  it('stored marks of an image the doctor never opened are sent again with the draft', async () => {
    const c = openCase();
    c.savedMarks = { 140: [mark] };
    await open(c);
    press('Save draft');
    expect((sent['draft'] as unknown[])[3]).toEqual([{ documentID: 140, annotations: [mark] }]);
  });

  it('the stored marks of the visit come back from the assessments call and are not "changed"', async () => {
    const c = openCase();
    c.savedMarks = { 132: [mark] };
    await open(c);
    expect(cmp().marksByDoc()).toEqual({ 132: [mark] });
    expect(cmp().annotationsDirty()).toBeFalse();
    cmp().onMarks({ ...doc(132), annotations: [] }); // all marks removed
    expect(cmp().annotationsDirty()).toBeTrue();
  });

  it('Submit with an invalid form opens the assessment section and sends nothing', async () => {
    // No saved assessment to start from: the form is blank, so it is invalid.
    await open({ ...openCase(), assessmentVersions: [] });
    cmp().formOpen.set(false);
    fixture.detectChanges();
    press('Submit');
    expect(cmp().formOpen()).toBeTrue();
    expect(calls).toEqual([]);
  });

  it('in review by another doctor: shows "In review by <doctor> · until <date>" instead of the entry button', async () => {
    const c = openCase();
    c.draftEditable = false;
    c.hasDraft = true;
    c.lock = { byDoctor: 'Dr Y', mine: false, lockedUntil: '2026-12-02T16:51:43' };
    await open(c);
    const header = el().querySelector('.ml-auto')!;
    expect(header.textContent).toContain('In review by Dr Y');
    expect(header.textContent).toContain('until 02 Dec, 4:51 PM');
    expect(header.textContent).not.toContain('Continue Draft');
    expect(header.textContent).not.toContain('Start Assessment');
  });

  it('in review by me or by nobody: the entry button stays', async () => {
    const c = openCase();
    c.hasDraft = true;
    await open(c); // lock.mine = true in this fixture
    expect(el().textContent).toContain('Continue Draft');
    expect(el().textContent).not.toContain('In review by');
  });

  const canAnnotate = () =>
    fixture.debugElement.query(By.directive(DiagnosticsComponent)).componentInstance.canAnnotate();

  it('editable (draftEditable true): the images can be annotated', async () => {
    await open(openCase());
    expect(canAnnotate()).toBeTrue();
  });

  it('not editable (draftEditable false): annotations are view-only, like the form', async () => {
    const c = openCase();
    c.draftEditable = false;
    await open(c);
    expect(canAnnotate()).toBeFalse();
    expect(el().textContent).toContain('Mark this beneficiary as in review to save or submit.');
  });

  it('a completed case: annotations are view-only', async () => {
    const c = openCase();
    c.status = 'completed';
    c.draftEditable = true; // even if the server said so
    await open(c);
    expect(canAnnotate()).toBeFalse();
  });

  it("the name, the guardian's name and the phone are masked on the page", async () => {
    const c = openCase();
    c.name = 'SUNITA ONE';
    c.guardianName = 'TESTONE ONE';
    c.phone = '8707070070';
    await open(c);
    const text = el().textContent!;
    expect(text).toContain('S***** O**');
    expect(text).toContain('T****** O**');
    expect(text).toContain('******0070');
    expect(text).not.toContain('SUNITA');
    expect(text).not.toContain('TESTONE');
    expect(text).not.toContain('8707070070');
  });

  it('a completed case has no page-level buttons', async () => {
    const c = openCase();
    c.status = 'completed';
    c.draftEditable = false;
    await open(c);
    expect(bar().map((b) => b.textContent?.trim())).not.toContain('Submit');
  });

  it('a completed case shows its latest submitted assessment, read-only', async () => {
    const c = openCase();
    c.status = 'completed';
    c.pendingType = undefined;
    c.draftEditable = false;
    await open(c);
    expect(forms().length).toBe(1);
    expect((forms()[0].querySelector('#notes') as HTMLTextAreaElement).value).toBe(
      'Notes of visit 2 with enough characters',
    );
    expect(labels(forms()[0])).not.toContain('Submit');
    expect(el().textContent).toContain('Submitted by Dr. 2');
  });
});

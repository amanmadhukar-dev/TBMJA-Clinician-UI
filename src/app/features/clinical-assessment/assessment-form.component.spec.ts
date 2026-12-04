import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Case } from '../../core/models/case.model';
import { caseWithCxr, caseWithoutCxr } from '../../testing/case-fixtures';
import { AssessmentFormComponent } from './assessment-form.component';

describe('AssessmentFormComponent (PRD rules)', () => {
  let fixture: ComponentFixture<AssessmentFormComponent>;
  let cmp: AssessmentFormComponent;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const f = () => (cmp as any).form as AssessmentFormComponent['form'];

  const setup = (c: Case) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(AssessmentFormComponent);
    fixture.componentRef.setInput('case', c);
    fixture.componentRef.setInput('specialist', {
      userId: 1,
      userName: 'd',
      fullName: 'Dr X',
      specialistType: 'Chest Physician',
      mappedLocation: 'L',
    });
    fixture.detectChanges();
    cmp = fixture.componentInstance;
  };
  const withCxr = caseWithCxr;
  const withoutCxr = caseWithoutCxr;

  afterEach(() => TestBed.inject(HttpTestingController).match(() => true));

  it('requires interpretation, notes (>=10 chars) and outcome', () => {
    setup(withCxr());
    expect(f().valid).toBeFalse();
    f().controls.interpretation.controls.options.setValue(['Consolidation']);
    f().controls.notes.setValue('too short');
    f().controls.outcome.setValue('normal');
    expect(f().controls.notes.errors?.['minlength']).toBeTruthy();
    f().controls.notes.setValue('Long enough assessment notes.');
    expect(f().valid).toBeTrue();
  });

  it('accepts free-text interpretation instead of dropdown options, max 500 chars', () => {
    setup(withCxr());
    f().controls.interpretation.controls.text.setValue('Right upper zone opacity');
    expect(f().controls.interpretation.valid).toBeTrue();
    f().controls.interpretation.controls.text.setValue('x'.repeat(501));
    expect(f().controls.interpretation.controls.text.errors?.['maxlength']).toBeTruthy();
  });

  it('quality = No disables everything except remarks and leaves the remark as it is', () => {
    setup(withCxr());
    f().controls.cxrQualityAdequate.setValue(false);
    expect(f().controls.interpretation.disabled).toBeTrue();
    expect(f().controls.notes.disabled).toBeTrue();
    expect(f().controls.outcome.disabled).toBeTrue();
    expect(f().controls.remarks.enabled).toBeTrue();
    expect(f().controls.remarks.value).toBe('');
    expect(f().valid).toBeTrue(); // can submit with nothing else

    f().controls.remarks.setValue('Blurry image');
    f().controls.cxrQualityAdequate.setValue(true);
    f().controls.cxrQualityAdequate.setValue(false);
    expect(f().controls.remarks.value).toBe('Blurry image');
    f().controls.remarks.setValue('');

    f().controls.cxrQualityAdequate.setValue(true);
    expect(f().controls.notes.enabled).toBeTrue();
    expect(f().controls.remarks.value).toBe('');
  });

  it('advice is enabled and required only when outcome is inconclusive; "other" needs details', () => {
    setup(withCxr());
    expect(f().controls.advice.disabled).toBeTrue();
    f().controls.outcome.setValue('inconclusive');
    expect(f().controls.advice.enabled).toBeTrue();
    expect(f().controls.advice.errors?.['required']).toBeTruthy();
    f().controls.advice.setValue(['other']);
    expect(f().controls.otherDetails.enabled).toBeTrue();
    expect(f().controls.otherDetails.errors?.['required']).toBeTruthy();
    f().controls.advice.setValue(['naat']);
    expect(f().controls.otherDetails.disabled).toBeTrue();
    f().controls.outcome.setValue('normal');
    expect(f().controls.advice.disabled).toBeTrue();
  });

  describe('saved assessments (dropdown)', () => {
    const payload = (notes: string, date = '2026-11-20') => ({
      assessmentDate: date,
      cxrQualityAdequate: true,
      interpretationOptions: [],
      interpretationText: 'Seen',
      notes,
      outcome: 'normal' as const,
      advice: [],
      otherInvestigationDetails: '',
      remarks: '',
    });
    const version = (id: string, draft: boolean, lastSavedAt: string, notes: string) => ({
      id,
      draft,
      lastSavedAt,
      specialistName: 'Dr Y',
      payload: payload(notes),
      record: null,
    });

    it('a re-review case starts from its newest saved assessment (today as the date)', () => {
      setup({
        ...withCxr(),
        draftEditable: true,
        assessmentVersions: [
          version('2', false, '2026-11-25T10:00:00', 'Newest notes here'),
          version('1', false, '2026-11-20T10:00:00', 'Older notes here'),
        ],
      });
      expect(f().controls.notes.value).toBe('Newest notes here');
      expect(f().controls.assessmentDate.value).toBe(new Date().toLocaleDateString('en-CA'));
      expect(cmp.version()?.id).toBe('2');
    });

    it('picking another assessment fills the form with it', () => {
      setup({
        ...withCxr(),
        assessmentVersions: [
          version('2', true, '2026-11-25T10:00:00', 'Newest notes here'),
          version('1', false, '2026-11-20T10:00:00', 'Older notes here'),
        ],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (cmp as any).selectVersion('1');
      expect(f().controls.notes.value).toBe('Older notes here');
      expect(cmp.version()?.id).toBe('1');
    });
  });

  it('beneficiaries without a CXR are treated as quality adequate = No (only remarks, not auto-filled)', () => {
    setup(withoutCxr());
    expect(f().controls.cxrQualityAdequate.disabled).toBeTrue();
    expect(f().controls.interpretation.disabled).toBeTrue();
    expect(f().controls.notes.disabled).toBeTrue();
    expect(f().controls.outcome.disabled).toBeTrue();
    expect(f().controls.remarks.value).toBe('');
    expect(f().valid).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('CXR not available');
    const spy = spyOn(cmp.submitted, 'emit');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (cmp as any).submit();
    expect(spy).toHaveBeenCalledWith(
      jasmine.objectContaining({ cxrQualityAdequate: false, remarks: '' }),
    );
  });

  it('assessment date: not in the future and not before the latest evidence date', () => {
    setup(withCxr());
    const d = f().controls.assessmentDate;
    d.setValue('2999-01-01');
    expect(d.errors?.['future']).toBeTrue();
    d.setValue('2000-01-01');
    expect(d.errors?.['beforeEvidence']).toBeTrue();
  });

  it('assessment date is compared by day only: the evidence day itself is allowed, whatever the time', () => {
    setup(withCxr()); // latest evidence: NAAT on 2026-11-13T10:00:00
    const d = f().controls.assessmentDate;
    d.setValue('2026-11-13');
    expect(d.errors?.['beforeEvidence']).toBeUndefined();
    d.setValue('2026-11-12');
    expect(d.errors?.['beforeEvidence']).toBeTrue();
    expect(fixture.nativeElement.textContent).not.toContain('T10:00:00');
  });

  it('remarks: max 200 chars and alphanumeric', () => {
    setup(withCxr());
    const r = f().controls.remarks;
    r.setValue('ok remark, 123');
    expect(r.valid).toBeTrue();
    r.setValue('bad <script> remark');
    expect(r.errors?.['pattern']).toBeTruthy();
    r.setValue('a'.repeat(201));
    expect(r.errors?.['maxlength']).toBeTruthy();
  });

  it('emits only applicable values on submit (stale hidden advice is dropped)', () => {
    setup(withCxr());
    const spy = spyOn(cmp.submitted, 'emit');
    f().patchValue({
      notes: 'Reviewed fully, normal CXR.',
      outcome: 'inconclusive',
      advice: ['naat'],
    });
    f().controls.interpretation.controls.options.setValue(['Normal study']);
    f().controls.outcome.setValue('normal'); // advice now disabled
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (cmp as any).submit();
    expect(spy).toHaveBeenCalledWith(
      jasmine.objectContaining({ outcome: 'normal', advice: [], otherInvestigationDetails: '' }),
    );
  });

  describe('drafts are saved only by the Save draft button', () => {
    const edit = (value: string) => {
      f().controls.notes.setValue(value);
      f().controls.notes.markAsDirty(); // what typing in the UI does
    };

    it('does NOT save when fields change, however long the doctor waits', fakeAsync(() => {
      setup(withCxr());
      const spy = spyOn(cmp.saveDraft, 'emit');
      edit('Cough');
      edit('Cough for 3 weeks');
      f().controls.outcome.setValue('normal');
      tick(60_000);
      expect(spy).not.toHaveBeenCalled();
    }));

    it('the Save draft button saves what is in the form right now', () => {
      setup(withCxr());
      const spy = spyOn(cmp.saveDraft, 'emit');
      edit('Cough for 3 weeks');
      cmp.onSaveDraft();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(jasmine.objectContaining({ notes: 'Cough for 3 weeks' }));
    });

    it('saves a half-filled form too (no validation)', () => {
      setup(withCxr());
      const spy = spyOn(cmp.saveDraft, 'emit');
      expect(f().valid).toBeFalse();
      cmp.onSaveDraft();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('tracks "unsaved" after an edit until markSaved (the page shows it next to its buttons)', () => {
      setup(withCxr());
      expect(cmp.unsaved()).toBeFalse();
      edit('Cough for 3 weeks');
      expect(cmp.unsaved()).toBeTrue();
      cmp.markSaved();
      expect(cmp.unsaved()).toBeFalse();
    });
  });

  describe('read-only until the doctor may edit (draftEditable)', () => {
    const el = () => fixture.nativeElement as HTMLElement;

    it('editable: the fields are enabled', () => {
      setup(withCxr());
      expect(f().controls.notes.enabled).toBeTrue();
    });

    it('not editable: every field is disabled', () => {
      setup(withCxr());
      fixture.componentRef.setInput('editable', false);
      fixture.detectChanges();
      expect(f().disabled).toBeTrue();
      // the controls that are not part of the reactive form are locked too
      expect(
        el().querySelector('app-assisted-textarea textarea')!.hasAttribute('disabled'),
      ).toBeTrue();
      expect(
        [...el().querySelectorAll('input[type=checkbox]')].every((i) => i.hasAttribute('disabled')),
      ).toBeTrue();
    });

    it('not editable: the outcome dropdown is read-only too (the select ignores form disabling)', () => {
      setup(withCxr());
      const select = () =>
        (fixture.nativeElement as HTMLElement).querySelector('z-select#outcome')!;
      expect(select().hasAttribute('data-disabled')).toBeFalse();
      fixture.componentRef.setInput('editable', false);
      fixture.detectChanges();
      expect(select().hasAttribute('data-disabled')).toBeTrue();
    });

    it('not editable: Submit and Save draft do nothing', () => {
      setup(withCxr());
      const submitted = spyOn(cmp.submitted, 'emit');
      const saveDraft = spyOn(cmp.saveDraft, 'emit');
      fixture.componentRef.setInput('editable', false);
      fixture.detectChanges();
      expect(cmp.submit()).toBeFalse();
      cmp.onSaveDraft();
      expect(submitted).not.toHaveBeenCalled();
      expect(saveDraft).not.toHaveBeenCalled();
    });

    it('becoming editable re-enables the fields according to the PRD rules', () => {
      setup(withCxr());
      f().controls.cxrQualityAdequate.setValue(false); // inadequate: only remarks stays enabled
      fixture.componentRef.setInput('editable', false);
      fixture.detectChanges();
      fixture.componentRef.setInput('editable', true);
      fixture.detectChanges();
      expect(f().controls.remarks.enabled).toBeTrue();
      expect(f().controls.notes.disabled).toBeTrue(); // still off: quality is not adequate
      expect(f().controls.cxrQualityAdequate.enabled).toBeTrue();
    });

    it('shows a saved draft read-only', () => {
      const c = withCxr();
      c.draft = {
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
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      fixture = TestBed.createComponent(AssessmentFormComponent);
      fixture.componentRef.setInput('case', c);
      fixture.componentRef.setInput('specialist', {
        userId: 1,
        userName: 'd',
        fullName: 'Dr X',
        specialistType: 'Chest Physician',
        mappedLocation: 'L',
      });
      fixture.componentRef.setInput('editable', false);
      fixture.detectChanges();
      cmp = fixture.componentInstance;
      expect(f().controls.notes.value).toBe('Cough for 3 weeks');
      expect(f().disabled).toBeTrue();
    });
  });

  describe('viewing a submitted visit (prefill, no actions)', () => {
    const visit = {
      id: '9',
      visitNo: 1,
      specialistName: 'Dr. A',
      specialistType: 'Chest Physician',
      submittedAt: '2026-11-20T10:00:00',
      assessmentDate: '2026-11-20',
      cxrQualityAdequate: true as boolean | null,
      interpretationOptions: [] as string[],
      interpretationText: 'Right upper zone opacity',
      notes: 'Cough for 3 weeks with night sweats',
      outcome: 'abnormal-tb' as const,
      advice: [] as ('naat' | 'repeat-cxr' | 'refer-specialist' | 'other')[],
      otherInvestigationDetails: '',
      remarks: 'Start evaluation',
    };
    const open = (over: Partial<typeof visit> = {}) => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      fixture = TestBed.createComponent(AssessmentFormComponent);
      fixture.componentRef.setInput('case', withCxr());
      fixture.componentRef.setInput('specialist', {
        userId: 1,
        userName: 'd',
        fullName: 'Dr X',
        specialistType: 'Chest Physician',
        mappedLocation: 'L',
      });
      fixture.componentRef.setInput('prefill', { ...visit, ...over });
      fixture.componentRef.setInput('editable', false);
      fixture.detectChanges();
      cmp = fixture.componentInstance;
      return fixture.nativeElement as HTMLElement;
    };

    it("shows that visit's values, read-only", () => {
      open();
      expect(f().controls.interpretation.controls.text.value).toBe('Right upper zone opacity');
      expect(f().controls.notes.value).toBe('Cough for 3 weeks with night sweats');
      expect(f().controls.outcome.value).toBe('abnormal-tb');
      expect(f().controls.remarks.value).toBe('Start evaluation');
      expect(f().disabled).toBeTrue();
    });

    it('has no buttons of its own: Save draft / Submit / Cancel live on the page', () => {
      const el = open();
      const labels = [...el.querySelectorAll('button')].map((b) => b.textContent?.trim());
      expect(labels).not.toContain('Save draft');
      expect(labels).not.toContain('Submit');
      expect(labels).not.toContain('Cancel');
    });

    it('a visit where the CXR quality was not adequate shows only the remarks', () => {
      open({
        cxrQualityAdequate: false,
        remarks: 'Image blurred',
        notes: '',
        interpretationText: '',
        outcome: undefined as never,
      });
      expect(f().controls.remarks.value).toBe('Image blurred');
      expect(fixture.nativeElement.textContent).toContain('Only Remarks can be entered');
    });
  });

  it('makes no knowledge-base (kb/...) requests - those APIs do not exist', () => {
    setup(withCxr());
    TestBed.inject(HttpTestingController).expectNone((r) => r.url.includes('/kb/'));
    expect(true).toBeTrue();
  });

  it('keeps the form dirty when the doctor typed while a draft save was in flight', () => {
    setup(withCxr());
    f().controls.notes.setValue('Notes at the time of the save press.');
    f().controls.notes.markAsDirty();
    cmp.onSaveDraft(); // payload (and snapshot) taken here
    f().controls.notes.setValue('Notes at the time of the save press, plus more typed later.');
    cmp.markSaved(); // the request succeeded
    expect(cmp.hasUnsavedChanges()).toBeTrue();
    expect(cmp.unsaved()).toBeTrue();
  });

  it('is clean after a save when nothing changed meanwhile', () => {
    setup(withCxr());
    f().controls.notes.setValue('Notes at the time of the save press.');
    f().controls.notes.markAsDirty();
    cmp.onSaveDraft();
    cmp.markSaved();
    expect(cmp.hasUnsavedChanges()).toBeFalse();
    expect(cmp.unsaved()).toBeFalse();
  });

  it('stays disabled when read-only, also after Cancel re-applies the field rules', () => {
    setup(withCxr());
    fixture.componentRef.setInput('editable', false);
    fixture.detectChanges();
    expect(f().disabled).toBeTrue();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (cmp as any).syncState();
    expect(f().controls.notes.disabled).toBeTrue();
    expect(f().controls.outcome.disabled).toBeTrue();
  });
});

import { AssessmentPayload } from '../../core/models/case.model';
import {
  AssessmentResult,
  describeResult,
  interpretationText,
  latestXrayExternalOrderId,
  isCompleted,
  outcomeFromApi,
  toAssessmentBody as buildBody,
} from './assessment-api.mapper';

const VISIT = 9050471001;
const base: AssessmentPayload = {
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

const toAssessmentBody = (x: AssessmentPayload) => buildBody(x, VISIT);
const p = (over: Partial<AssessmentPayload>): AssessmentPayload => ({ ...base, ...over });

describe('toAssessmentBody - the three documented shapes', () => {
  it('(a) clear outcome: interpretation, notes, outcome, remarks', () => {
    expect(
      toAssessmentBody(
        p({
          interpretationText: 'Right upper zone opacity, suggestive of TB',
          notes: 'Cough for 3 weeks with weight loss and night sweats',
          outcome: 'abnormal-tb',
          remarks: 'Start evaluation for treatment',
        }),
      ),
    ).toEqual({
      visitCode: VISIT,
      assessmentDate: '2026-11-27',
      cxrQualityAdequate: true,
      cxrInterpretation: 'Right upper zone opacity, suggestive of TB',
      clinicalNotes: 'Cough for 3 weeks with weight loss and night sweats',
      outcome: 'SUGGESTIVE_OF_TB',
      remarks: 'Start evaluation for treatment',
    });
  });

  it('(b) inconclusive: advice + details, and NO remarks key', () => {
    const body = toAssessmentBody(
      p({
        interpretationText: 'Hazy shadow, not clear',
        notes: 'Symptoms present but X-ray not conclusive',
        outcome: 'inconclusive',
        advice: ['naat', 'other'],
        otherInvestigationDetails: 'CBC and ESR',
        remarks: 'this must not be sent',
      }),
    );
    expect(body).toEqual({
      visitCode: VISIT,
      assessmentDate: '2026-11-27',
      cxrQualityAdequate: true,
      cxrInterpretation: 'Hazy shadow, not clear',
      clinicalNotes: 'Symptoms present but X-ray not conclusive',
      outcome: 'INCONCLUSIVE',
      advice: ['NAAT', 'OTHER_INVESTIGATIONS'],
      otherInvestigationDetails: 'CBC and ESR',
    });
    expect('remarks' in body).toBeFalse();
  });

  it('(b) leaves out the details when "other" is not among the advice', () => {
    const body = toAssessmentBody(
      p({ outcome: 'inconclusive', advice: ['naat'], otherInvestigationDetails: 'stale text' }),
    );
    expect(body.advice).toEqual(['NAAT']);
    expect('otherInvestigationDetails' in body).toBeFalse();
  });

  it('(c) quality not adequate: ONLY date, cxrQualityAdequate:false and remarks', () => {
    expect(
      toAssessmentBody(
        p({
          cxrQualityAdequate: false,
          remarks: 'Image blurred',
          // stale values from before the doctor switched to "No" must not leak through
          interpretationText: 'old',
          notes: 'old',
          outcome: 'normal',
        }),
      ),
    ).toEqual({
      visitCode: VISIT,
      assessmentDate: '2026-11-27',
      cxrQualityAdequate: false,
      remarks: 'Image blurred',
    });
  });

  it('maps every outcome to the backend enum', () => {
    const map = (o: AssessmentPayload['outcome']) => toAssessmentBody(p({ outcome: o })).outcome;
    expect(map('normal')).toBe('NORMAL');
    expect(map('abnormal-tb')).toBe('SUGGESTIVE_OF_TB');
    expect(map('abnormal-not-tb')).toBe('NOT_SUGGESTIVE_OF_TB');
    expect(map('inconclusive')).toBe('INCONCLUSIVE');
  });
});

describe('toAssessmentBody - drafts (whatever is filled in so far)', () => {
  it('sends just the date and quality when nothing else is typed', () => {
    expect(toAssessmentBody(p({}))).toEqual({
      visitCode: VISIT,
      assessmentDate: '2026-11-27',
      cxrQualityAdequate: true,
    });
  });

  it('matches the draft sample: date, quality, interpretation, notes', () => {
    expect(
      toAssessmentBody(
        p({ interpretationText: 'Right upper zone opacity', notes: 'Cough for 3 weeks' }),
      ),
    ).toEqual({
      visitCode: VISIT,
      assessmentDate: '2026-11-27',
      cxrQualityAdequate: true,
      cxrInterpretation: 'Right upper zone opacity',
      clinicalNotes: 'Cough for 3 weeks',
    });
  });

  it('omits cxrQualityAdequate for beneficiaries without a CXR (null)', () => {
    expect('cxrQualityAdequate' in toAssessmentBody(p({ cxrQualityAdequate: null }))).toBeFalse();
  });

  it('trims text and drops blank values', () => {
    const b = toAssessmentBody(p({ notes: '   ', remarks: '  ', interpretationText: ' x ' }));
    expect(b).toEqual({
      visitCode: VISIT,
      assessmentDate: '2026-11-27',
      cxrQualityAdequate: true,
      cxrInterpretation: 'x',
    });
  });
});

describe('interpretationText', () => {
  it('joins chips and free text into the single API string', () => {
    expect(
      interpretationText({
        interpretationOptions: ['Consolidation', 'Cavitation'],
        interpretationText: '',
      }),
    ).toBe('Consolidation, Cavitation');
    expect(
      interpretationText({ interpretationOptions: ['Consolidation'], interpretationText: ' RUZ ' }),
    ).toBe('Consolidation. RUZ');
    expect(interpretationText({ interpretationOptions: [], interpretationText: 'text' })).toBe(
      'text',
    );
  });
});

describe('result helpers', () => {
  const result = (over: Partial<AssessmentResult>): AssessmentResult => ({
    caseID: 54,
    assessmentID: 12,
    visitNo: 1,
    status: 'PENDING_RE_REVIEW',
    retestRequests: ['NAAT'],
    message: 'Assessment submitted',
    ...over,
  });

  it('says what was requested', () => {
    expect(describeResult(result({}))).toBe('Assessment submitted. Requested: NAAT.');
    expect(describeResult(result({ retestRequests: [] }))).toBe('Assessment submitted');
    expect(
      describeResult(result({ retestRequests: ['REPEAT_CXR', 'OTHER_INVESTIGATIONS'] })),
    ).toContain('repeat chest X-ray, other investigations');
  });

  it('knows which tab the case moved to', () => {
    expect(isCompleted(result({ status: 'COMPLETED' }))).toBeTrue();
    expect(isCompleted(result({ status: 'PENDING_RE_REVIEW' }))).toBeFalse();
  });

  it('maps the backend outcome enum back to the form value', () => {
    expect(outcomeFromApi('SUGGESTIVE_OF_TB')).toBe('abnormal-tb');
    expect(outcomeFromApi(undefined)).toBeNull();
  });
});

describe('latestXrayExternalOrderId', () => {
  const o = (orderType: string, externalOrderID: string | null, orderedOn: string) => ({
    orderType,
    externalOrderID,
    orderedOn,
  });

  it('takes the latest X-ray order that has an external id', () => {
    expect(
      latestXrayExternalOrderId([
        o('XRAY_CHEST', 'OLD', '2026-11-01T10:00:00'),
        o('XRAY_CHEST', 'NEW', '2026-12-01T18:37:19'),
        o('MTB', 'MTB-1', '2026-12-02T10:00:00'),
        o('XRAY_CHEST', null, '2026-12-03T10:00:00'),
      ]),
    ).toBe('NEW');
  });

  it('is undefined when there is none', () => {
    expect(latestXrayExternalOrderId([])).toBeUndefined();
    expect(latestXrayExternalOrderId(undefined)).toBeUndefined();
  });
});

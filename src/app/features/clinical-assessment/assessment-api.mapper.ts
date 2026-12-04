import {
  Advice,
  ApiDeviceOrder,
  ApiAssessmentDraft,
  ImageAnnotation,
  AssessmentPayload,
  CxrAnnotationRequest,
  AssessmentRecord,
  ImageMarks,
  Outcome,
} from '../../core/models/case.model';

// ---- Clinical Assessment API: POST clinicalAssessment/case/{caseID}/assessment/{draft|submit} ----

export type ApiOutcome = 'NORMAL' | 'SUGGESTIVE_OF_TB' | 'NOT_SUGGESTIVE_OF_TB' | 'INCONCLUSIVE';

export const OUTCOME_TO_API: Record<Outcome, ApiOutcome> = {
  normal: 'NORMAL',
  'abnormal-tb': 'SUGGESTIVE_OF_TB',
  'abnormal-not-tb': 'NOT_SUGGESTIVE_OF_TB',
  inconclusive: 'INCONCLUSIVE',
};

/**
 * NAAT and OTHER_INVESTIGATIONS are confirmed by the API samples. The other two are inferred from
 * the saved assessment's flags (adviceRepeatCxr, adviceReferHigherCentre) - confirm with the backend.
 */
export const ADVICE_TO_API: Record<Advice, string> = {
  naat: 'NAAT',
  other: 'OTHER_INVESTIGATIONS',
  'repeat-cxr': 'REPEAT_CXR',
  'refer-specialist': 'REFER_HIGHER_CENTRE',
};

export const outcomeFromApi = (v: string | undefined): Outcome | null =>
  (Object.keys(OUTCOME_TO_API) as Outcome[]).find((k) => OUTCOME_TO_API[k] === v) ?? null;

/** Request body of both the draft and the submit call; which keys are present depends on the case below. */
export interface AssessmentBody {
  /** The visit the assessment belongs to; the API requires it on submit. */
  visitCode: number;
  /** yyyy-mm-dd */
  assessmentDate: string;
  cxrQualityAdequate?: boolean;
  cxrInterpretation?: string;
  clinicalNotes?: string;
  outcome?: ApiOutcome;
  advice?: string[];
  otherInvestigationDetails?: string;
  remarks?: string;
  /** Submit only: external id of the latest X-ray device order. */
  xrayExternalOrderID?: string;
  /**
   * The marks of every image the doctor changed, each replacing that image's stored marks (an image
   * with every mark removed is sent with an empty list). Absent when no marks changed.
   */
  cxrAnnotations?: CxrAnnotationRequest[];
}

/** `externalOrderID` of the latest X-ray device order (by `orderedOn`) that has one. */
export function latestXrayExternalOrderId(
  orders: Pick<ApiDeviceOrder, 'orderType' | 'externalOrderID' | 'orderedOn'>[] | null | undefined,
): string | undefined {
  return (
    [...(orders ?? [])]
      .filter((o) => o.orderType?.toUpperCase().startsWith('XRAY') && !!o.externalOrderID)
      .sort((a, b) => (b.orderedOn ?? '').localeCompare(a.orderedOn ?? ''))[0]?.externalOrderID ??
    undefined
  );
}

/** Chips and free text become the API's single interpretation string. */
export function interpretationText(
  p: Pick<AssessmentPayload, 'interpretationOptions' | 'interpretationText'>,
): string {
  const chips = p.interpretationOptions.join(', ');
  const text = p.interpretationText.trim();
  return chips && text ? `${chips}. ${text}` : chips || text;
}

/**
 * The API's three body shapes, built from the form's values (empty values are left out):
 *  - CXR quality NOT adequate -> only assessmentDate, cxrQualityAdequate: false and remarks
 *  - outcome INCONCLUSIVE     -> interpretation, notes, outcome, advice (+ details); NO remarks
 *  - any other outcome        -> interpretation, notes, outcome, remarks
 * The same builder serves drafts (whatever is filled in so far) and the final submit.
 */
export function toAssessmentBody(
  p: AssessmentPayload,
  visitCode: number,
  marks: ImageMarks[] = [],
): AssessmentBody {
  const body = assessmentFields(p, visitCode);
  if (marks.length) {
    body.cxrAnnotations = marks.map((m) => ({
      imageID: m.documentID,
      dicom: null,
      note: null,
      annotations: m.annotations.map(({ id, tool, comment, shape }) => ({
        id,
        tool,
        comment,
        shape,
      })),
    }));
  }
  return body;
}

function assessmentFields(p: AssessmentPayload, visitCode: number): AssessmentBody {
  const body: AssessmentBody = { visitCode, assessmentDate: p.assessmentDate };
  const remarks = p.remarks.trim();

  if (p.cxrQualityAdequate === false) {
    body.cxrQualityAdequate = false;
    if (remarks) body.remarks = remarks;
    return body;
  }

  if (typeof p.cxrQualityAdequate === 'boolean') body.cxrQualityAdequate = p.cxrQualityAdequate;
  const interpretation = interpretationText(p);
  if (interpretation) body.cxrInterpretation = interpretation;
  if (p.notes.trim()) body.clinicalNotes = p.notes.trim();
  if (p.outcome) body.outcome = OUTCOME_TO_API[p.outcome];

  if (p.outcome === 'inconclusive') {
    if (p.advice.length) body.advice = p.advice.map((a) => ADVICE_TO_API[a]);
    if (p.advice.includes('other') && p.otherInvestigationDetails.trim()) {
      body.otherInvestigationDetails = p.otherInvestigationDetails.trim();
    }
  } else if (remarks) {
    body.remarks = remarks;
  }
  return body;
}

/** `data` of a successful submit, plus the server's message. */
export interface AssessmentResult {
  caseID: number;
  assessmentID: number;
  visitNo: number;
  /** COMPLETED | PENDING_RE_REVIEW */
  status: string;
  /** Retests the backend raised, e.g. ["NAAT"]. */
  retestRequests: string[];
  message: string;
}

const RETEST_LABELS: Record<string, string> = {
  NAAT: 'NAAT',
  REPEAT_CXR: 'repeat chest X-ray',
  OTHER_INVESTIGATIONS: 'other investigations',
};

/** Toast text after a submit: the server's message plus any retest it requested. */
export function describeResult(r: AssessmentResult): string {
  const retests = (r.retestRequests ?? []).map((x) => RETEST_LABELS[x] ?? x.toLowerCase());
  return retests.length ? `${r.message}. Requested: ${retests.join(', ')}.` : r.message;
}

/** Completed cases go to the Completed tab, everything else to Pending > Re-review. */
export const isCompleted = (r: Pick<AssessmentResult, 'status'>): boolean =>
  r.status.toUpperCase().startsWith('COMPLETED');

/** A saved draft (or submitted assessment) -> the form's values, to prefill / show read-only. */
export function assessmentToPayload(a: ApiAssessmentDraft): AssessmentPayload {
  const advice: Advice[] = [];
  if (a.adviceNaat) advice.push('naat');
  if (a.adviceRepeatCxr) advice.push('repeat-cxr');
  if (a.adviceReferHigherCentre) advice.push('refer-specialist');
  if (a.adviceOtherInvestigations) advice.push('other');
  return {
    assessmentDate: a.assessmentDate,
    // Keep the persisted value: null (no CXR, field omitted on save) stays distinct from an
    // explicit false (image rated inadequate).
    cxrQualityAdequate: a.cxrQualityAdequate,
    // The API stores one string; the form's chips cannot be recovered from it, so it is shown as text.
    interpretationOptions: [],
    interpretationText: a.cxrInterpretation ?? '',
    notes: a.clinicalNotes ?? '',
    outcome: outcomeFromApi(a.outcome ?? undefined),
    advice,
    otherInvestigationDetails: a.otherInvestigationDetails ?? '',
    remarks: a.remarks ?? '',
  };
}

const SPECIALISTS: Record<string, string> = {
  MEDICAL_OFFICER: 'Medical Officer (MO)',
  CHEST_PHYSICIAN: 'Chest Physician',
  RADIOLOGIST: 'Radiologist',
};

/** A submitted assessment -> a row of "previous visits". */
/** The stored marks of an assessment, per image (documentID). */
export function assessmentMarks(
  a: ApiAssessmentDraft | undefined,
): Record<number, ImageAnnotation[]> {
  return Object.fromEntries(
    (a?.cxrAnnotations ?? []).map((c) => [
      c.imageID,
      (c.annotations ?? []).map((m) => ({
        id: m.id,
        tool: m.tool,
        comment: m.comment ?? '',
        author: m.author ?? '',
        updatedAt: m.updatedAt ?? '',
        shape: m.shape,
      })),
    ]),
  );
}

export function assessmentToRecord(a: ApiAssessmentDraft): AssessmentRecord {
  return {
    ...assessmentToPayload(a),
    id: String(a.assessmentID),
    visitNo: a.visitNo ?? undefined,
    specialistName: a.doctorName,
    specialistType:
      SPECIALISTS[a.specialistType] ??
      a.specialistType
        .toLowerCase()
        .split('_')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' '),
    submittedAt: a.submittedAt ?? a.lastSavedAt ?? a.assessmentDate,
  };
}

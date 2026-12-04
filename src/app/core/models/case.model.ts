/**
 * Domain model for the Clinical Assessment & Diagnosis module (TBMJA PRD - Clinical Specialist).
 *
 * Principle from the PRD: diagnostic data (CXR, NAAT, culture) and the beneficiary summary are
 * READ-ONLY here. The specialist's input is stored as a separate AssessmentRecord and never
 * overwrites a test result.
 */
export type CaseStatus = 'pending' | 'completed';
export type PendingType = 'initial' | 're-review';
export type Gender = 'Male' | 'Female' | 'Transgender';
export type AreaType =
  'Tribal-NPVTG' | 'Tribal-PVTG' | 'Rural' | 'Urban' | 'Urban Slum' | 'Unknown';

/** Why the beneficiary was auto-listed (PRD "Listing Rules"). */
export type ListingReason = 'cxr-abnormal-naat-negative' | 'cxr-not-possible' | 'child-3-14';

export type Outcome = 'normal' | 'abnormal-tb' | 'abnormal-not-tb' | 'inconclusive';
export type Advice = 'naat' | 'repeat-cxr' | 'refer-specialist' | 'other';

export const OUTCOME_LABELS: Record<Outcome, string> = {
  normal: 'Normal',
  'abnormal-tb': 'Abnormal - Suggestive of TB',
  'abnormal-not-tb': 'Abnormal - Not Suggestive of TB',
  inconclusive: 'Assessment inconclusive / additional information required',
};

export const ADVICE_LABELS: Record<Advice, string> = {
  naat: 'Advice NAAT',
  'repeat-cxr': 'Repeat Chest X-ray',
  'refer-specialist': 'Referred to a specialist or a higher centre for further clinical evaluation',
  other: 'Advice other Investigations',
};

/** Result chips shown on the beneficiary card. */
export type TbSymptomStatus = 'symptomatic' | 'asymptomatic';
export type CxrStatus = 'abnormal' | 'normal' | 'not-done';
export type NaatStatus = 'positive' | 'negative' | 'not-done';

/** GET clinicalAssessment/counts - numbers behind the Home card. */
export interface CaseCounts {
  total: number;
  pending: number;
  pendingInitial: number;
  pendingReReview: number;
  /** Re-review cases that have new evidence waiting. */
  reReviewWithNewEvidence: number;
  inReview: number;
  completed: number;
}

// ---- Clinical Assessment API: POST clinicalAssessment/list --------------------------------

export type ApiCaseTab = 'PENDING' | 'COMPLETED';
export type ApiCaseType = 'INITIAL' | 'RE_REVIEW';
export type ApiCaseSort = 'DATE_LISTED_OLDEST' | 'DATE_LISTED_NEWEST' | 'NAME_AZ';

/** Request body of the list endpoint (page is 0-based, size 1-100, search max 100 chars). */
export interface CaseListRequest {
  tab: ApiCaseTab;
  /** Only meaningful for the PENDING tab. */
  type?: ApiCaseType | null;
  sort?: ApiCaseSort | null;
  vanID?: number | null;
  /** false = Clinical Assessment card, true = CXR Assessment card. */
  aiInvalidCxr: boolean;
  search?: string | null;
  page?: number;
  size?: number;
}

/** One entry of `data.cases`. */
export interface ApiCase {
  caseID: number;
  /** e.g. PENDING_INITIAL */
  status: string;
  /** ISO local date-time. */
  dateListed: string;
  daysWaiting: number;
  camp: { vanID: number; vanName: string } | null;
  /** e.g. ABNORMAL_CXR, NO_CXR_HIGH_RISK, CHILD */
  reasons: string[];
  newEvidence: boolean;
  openRetests: unknown[];
  inReview: {
    inReview: boolean;
    byDoctor: string | null;
    mine: boolean;
    lockedUntil: string | null;
  };
  beneficiary: {
    benRegID: number;
    beneficiaryID: number;
    nikshayID: string | null;
    fullName: string;
    age: number | null;
    gender: string | null;
    relativeName: string | null;
    relation: string | null;
    phone: string | null;
    village: string | null;
    areaType: string | null;
  };
  indicators: {
    /** SYMPTOMATIC | ASYMPTOMATIC */
    symptoms: string;
    /** ABNORMAL | NORMAL | NOT_DONE | PENDING */
    xray: string;
    /** POSITIVE | NEGATIVE | NOT_DONE | PENDING */
    naat: string;
  };
}

export interface CaseListPage {
  cases: ApiCase[];
  /** 0-based */
  page: number;
  size: number;
  /** Matches across ALL pages for the requested tab / type / search. */
  total: number;
}

/** What the beneficiary card needs, derived from an {@link ApiCase}. */
export interface CaseCardItem {
  /** caseID as a string (it is a route segment). */
  id: string;
  name: string;
  age: number | null;
  gender: string;
  amritId: string;
  nikshayId: string | null;
  guardianRelation: string | null;
  guardianName: string | null;
  phone: string | null;
  village: string | null;
  areaType: string | null;
  camp: string | null;
  listedOn: string;
  daysWaiting: number;
  /** Raw API status (PENDING_INITIAL | PENDING_RE_REVIEW | COMPLETED ...), handed to the detail page. */
  status: string;
  /** Human labels of why the beneficiary was listed. */
  reasons: string[];
  hasNewEvidence: boolean;
  inReview: { byDoctor: string | null; mine: boolean; lockedUntil: string | null } | null;
  /** Raw indicator values from the API, mapped to chips by the card. */
  symptoms: string;
  xray: string;
  naat: string;
  /** A CXR image exists (done or pending a read) - drives the CXR Assessment section. */
  cxrAvailable: boolean;
}

// ---- Clinical Assessment API: GET clinicalAssessment/case/{caseID}/beneficiary ------------

export interface ApiAddress {
  addressLine1: string | null;
  addressLine2: string | null;
  addressLine3: string | null;
  village: string | null;
  subDistrict: string | null;
  district: string | null;
  state: string | null;
  pinCode: string | null;
}

export interface ApiProfile {
  benRegID: number;
  beneficiaryID: number;
  nikshayID: string | null;
  title: string | null;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  fullName: string;
  gender: string | null;
  /** yyyy-mm-dd */
  dateOfBirth: string | null;
  age: number | null;
  maritalStatus: string | null;
  fatherName: string | null;
  motherName: string | null;
  spouseName: string | null;
  headOfFamilyRelation: string | null;
  education: string | null;
  occupation: string | null;
  religion: string | null;
  community: string | null;
  residentialArea: string | null;
  preferredPhone: string | null;
  otherPhones: string[];
  email: string | null;
  currentAddress: ApiAddress | null;
  permanentAddress: ApiAddress | null;
  registeredOn: string | null;
}

export type ApiXrayState = 'ABNORMAL' | 'NORMAL' | 'INVALID' | 'NOT_DONE' | 'PENDING';
export type ApiNaatState = 'POSITIVE' | 'NEGATIVE' | 'NOT_DONE' | 'PENDING';

/** One TB screening visit (ScreeningDetails). Flags are true / false / null (not asked). */
export interface ApiScreening {
  screeningID: number;
  /** ISO date-time */
  visitDate: string;
  vanID: number | null;
  visitCode: number | null;
  /** "Yes" / "No" */
  symptomatic: string | null;
  coughMoreThan2Weeks: boolean | null;
  feverMoreThan2Weeks: boolean | null;
  bloodInSputum: boolean | null;
  weightLoss: boolean | null;
  nightSweats: boolean | null;
  riseOfFever: boolean | null;
  lossOfAppetite: boolean | null;
  chestPain: boolean | null;
  shortnessOfBreath: boolean | null;
  fatigue: boolean | null;
  failureToGainWeight: boolean | null;
  decreasedActivityOrPlayfulness: boolean | null;
  /** true when "other symptoms" were noted; the text is in `otherSymptomsDetails`. */
  otherSymptoms: boolean | null;
  otherSymptomsDetails?: string | null;
  historyOfTb: boolean | null;
  tbInLastFiveYears: boolean | null;
  takingAntiTbDrugs: boolean | null;
  familyMemberWithTb: boolean | null;
  contactWithTbPatient: boolean | null;
  tobaccoUser: boolean | null;
  diabetic: boolean | null;
  /** A JSON-encoded string array ("[\"PREGNANCY\"]"), or plain text such as "None of the above". */
  keyPopulationRiskFactors: string | null;
  /** Free text, e.g. "Non-reactive" / "UNKNOWN". */
  hivStatus: string | null;
  referredForChestXray?: boolean | null;
  referredForSputumCollection?: boolean | null;
  sputumSampleSubmittedAt?: string | null;
  recommendedForTruenat?: boolean | null;
  recommendedForLiquidCulture?: boolean | null;
  testDenialReasons?: string | null;
}

/** One CXR / sputum / NAAT test record (AppTestDetails). */
export interface ApiAppTest {
  testID: number;
  visitDate: string;
  vanID?: number | null;
  visitCode?: number | null;
  referredForChestXray: boolean | null;
  chestXrayDenialReason: string | null;
  chestXrayDenialReasonOther: string | null;
  chestXrayConducted: boolean | null;
  chestXrayNotConductedReason: string | null;
  chestXrayNotConductedReasonOther: string | null;
  chestXrayResult: string | null;
  xrayState: ApiXrayState | null;
  referredForSputumCollection?: boolean | null;
  sputumDenialReason?: string | null;
  sputumDenialReasonOther?: string | null;
  sputumSubmittedAt?: string | null;
  sputumCollectionDate?: string | null;
  naatConducted: boolean | null;
  naatNotConductedReason: string | null;
  naatNotConductedReasonOther: string | null;
  naatResult: string | null;
  naatState: ApiNaatState | null;
  recommendedForLiquidCulture?: boolean | null;
  liquidCultureResult: string | null;
  recordedOn: string | null;
}

/**
 * A file of a device order (DocumentDetails). `documentID` is what GET case/{caseID}/documents/{documentID}
 * downloads, and also the `imageID` for CXR annotations. `assetType` PRIMARY_CAPTURE is the image,
 * REPORT a PDF. Only `available: true` files exist in storage.
 */
export interface ApiDocument {
  documentID: number;
  /** XRAY_CHEST, XRAY_CHEST_ANNOTATED, CAD, MTB_REPORT, MTB_PLUS_REPORT, MDR_RIF_REPORT */
  documentType: string;
  /** PRIMARY_CAPTURE | REPORT */
  assetType: string;
  contentType: string;
  fileName: string;
  createdOn?: string;
  available: boolean;
}

/** GET case/{caseID}/documents/{documentID}: a short-lived (see expiresInSeconds) link to the file. */
export interface ApiDocumentLink {
  documentID: number;
  documentType: string;
  contentType: string;
  fileName: string;
  downloadUrl: string;
  expiresInSeconds: number;
}

export interface ApiDeviceResult {
  resultType: string;
  resultSummary: string | null;
  xrayState: ApiXrayState | null;
  naatState: ApiNaatState | null;
  providerStatus?: string | null;
  tbPresence?: boolean | null;
  tbConfidence?: number | null;
  drugResistancePresence?: boolean | null;
  receivedOn: string | null;
}

/** DeviceOrderDetails: a lab / imaging order and its results and files. */
export interface ApiDeviceOrder {
  orderID: number;
  externalOrderID?: string | null;
  /** e.g. MTB, XRAY_CHEST */
  orderType: string;
  status: string;
  provider?: string | null;
  vanID?: number | null;
  visitCode?: number | null;
  orderedOn: string;
  reasonToClose?: string | null;
  errorMessage?: string | null;
  results: ApiDeviceResult[];
  documents: ApiDocument[];
}

/** TbSuspectedDetails. */
export interface ApiTbSuspected {
  suspectedID: number;
  visitDate: string;
  visitLabel: string | null;
  vanID?: number | null;
  visitCode?: number | null;
  reasonForSuspicion?: string | null;
  typeOfTbCase?: string | null;
  referred?: boolean | null;
  sputumCollected?: boolean | null;
  sputumSubmitted?: string | null;
  sputumTestResult: string | null;
  reasonForRefusalSputum?: string | null;
  chestXrayDone?: boolean | null;
  chestXrayResult: string | null;
  reasonForRefusalXray?: string | null;
  reasonForRefusalMtb?: string | null;
  mdrRifResult?: string | null;
  reasonForRefusalMdrRif?: string | null;
  liquidCultureConducted?: boolean | null;
  liquidCultureResult: string | null;
  tbConfirmed: boolean | null;
  drtbConfirmed?: boolean | null;
  referralFacility?: string | null;
  nikshayID?: string | null;
  followUps?: string | null;
}

/** TbConfirmedDetails (dates are yyyy-mm-dd). Not shown on the page yet. */
export interface ApiTbConfirmed {
  confirmedID: number;
  regimenType: string | null;
  treatmentStartDate: string | null;
  expectedTreatmentCompletionDate: string | null;
  followUpDate: string | null;
  monthlyFollowUpDone: string | null;
  adherenceToMedicines: string | null;
  anyDiscomfort: boolean | null;
  treatmentCompleted: boolean | null;
  actualTreatmentCompletionDate: string | null;
  treatmentOutcome: string | null;
  reasonForNotCompleting: string | null;
  dateOfDeath: string | null;
  placeOfDeath: string | null;
  reasonForDeath: string | null;
  remarks: string | null;
  recordedOn: string | null;
}

// ---- Clinical Assessment API: GET clinicalAssessment/case/{caseID}/assessments ------------

/**
 * A saved assessment, draft or submitted (field names from the backend's draft sample).
 * Advice is stored as four booleans here, while the draft / submit REQUEST sends an `advice[]` list.
 */
export interface ApiAssessmentDraft {
  assessmentID: number;
  /** null while it is a draft */
  visitNo: number | null;
  draft: boolean;
  /** yyyy-mm-dd */
  assessmentDate: string;
  doctorUserID: number;
  doctorName: string;
  /** e.g. MEDICAL_OFFICER */
  specialistType: string;
  cxrAvailable: boolean;
  cxrQualityAdequate: boolean | null;
  cxrInterpretation: string | null;
  clinicalNotes: string | null;
  /** NORMAL | SUGGESTIVE_OF_TB | NOT_SUGGESTIVE_OF_TB | INCONCLUSIVE */
  outcome: string | null;
  adviceNaat: boolean;
  adviceRepeatCxr: boolean;
  adviceReferHigherCentre: boolean;
  adviceOtherInvestigations: boolean;
  otherInvestigationDetails: string | null;
  remarks: string | null;
  resultingStatus: string | null;
  submittedAt: string | null;
  lastSavedAt: string | null;
  /** The marks drawn on this assessment's images, one entry per image. */
  cxrAnnotations?: ApiCxrAnnotation[] | null;
}

/** One image's marks as the assessments call returns them (the backend adds who / when). */
export interface ApiCxrAnnotation {
  caseID?: number;
  imageID: number;
  versionNo?: number | null;
  lastSavedAt?: string | null;
  savedBy?: string | null;
  note?: string | null;
  dicom?: unknown;
  annotations: {
    id: string;
    tool: string;
    comment: string;
    authorUserID?: number;
    author?: string | null;
    updatedAt?: string | null;
    shape: Record<string, unknown>;
  }[];
}

/**
 * `data` of the assessments call. The exact shape of this endpoint was not documented, so it is
 * read tolerantly: `draft` (object | null) and, if present, a list of
 * past assessments under `assessments`.
 */
export interface ApiAssessmentsResponse {
  draft?: ApiAssessmentDraft | null;
  assessments?: ApiAssessmentDraft[];
}

/** Who holds the review lock on a case (from the list card's `inReview`). */
export interface CaseLock {
  byDoctor: string | null;
  mine: boolean;
  lockedUntil: string | null;
}

/** anthropometry[0]: body measurements (AnthropometryDetails). */
export interface ApiAnthropometry {
  visitCode?: number | null;
  anthropometryID?: number;
  recordedOn?: string | null;
  weightKg: number | null;
  heightCm: number | null;
  bmi: number | null;
  headCircumferenceCm?: number | null;
  midUpperArmCircumferenceCm?: number | null;
  waistCircumferenceCm?: number | null;
  hipCircumferenceCm?: number | null;
  waistHipRatio?: number | null;
}

/** vitals[0] (VitalsDetails). Temperature is a bare value (the Normal / Fever label is derived by the UI). */
export interface ApiVital {
  visitCode?: number | null;
  vitalsID?: number;
  recordedOn?: string | null;
  temperature: number | null;
  pulseRate: number | null;
  respiratoryRate?: number | null;
  systolicBp: number | null;
  diastolicBp: number | null;
  bloodPressureStatus?: string | null;
  bloodGlucoseFasting?: number | null;
  bloodGlucoseRandom: number | null;
  bloodGlucose2hrPp?: number | null;
  diabeticStatus?: string | null;
  spo2?: string | null;
  hemoglobin?: number | null;
}

/** generalExaminations[0]: examination findings. Signs are text such as "Present" / "Absent". */
export interface ApiGeneralExamination {
  examinedOn?: string | null;
  visitCode?: number | null;
  pulseRate: number | null;
  systolicBp: number | null;
  diastolicBp: number | null;
  randomBloodSugar: number | null;
  pallor: string | null;
  icterus: string | null;
  cyanosis: string | null;
  clubbing: string | null;
  lymphadenopathy: string | null;
  oedema: string | null;
  hivStatus: string | null;
  /** One comma-separated text (unlike the screening's JSON list). */
  keyPopulationRiskFactors: string | null;
}

/** ChiefComplaintDetails: `duration` is a number, its unit is separate ("3" + "Weeks"). */
export interface ApiChiefComplaint {
  complaint: string | null;
  duration: number | null;
  unitOfDuration?: string | null;
  description?: string | null;
}

/** PrescribedDrugDetails: `duration` is text ("5") with `durationUnit` ("Days"). */
export interface ApiPrescribedDrug {
  drugName: string | null;
  brandName?: string | null;
  form?: string | null;
  strength: string | null;
  dose?: string | null;
  route?: string | null;
  frequency: string | null;
  duration: string | null;
  durationUnit: string | null;
  relationToFood?: string | null;
  specialInstruction?: string | null;
  quantityPrescribed?: number | null;
}

/** PrescriptionDetails. */
export interface ApiPrescription {
  diagnosisProvided?: string | null;
  instruction?: string | null;
  confirmatoryDiagnosis?: string | null;
  externalInvestigation?: string | null;
  remarks: string | null;
  referredToInstitute?: string | null;
  counsellingProvided?: string | null;
}

/** OpdVisitDetails: complaints, drugs and prescriptions are separate lists (not paired with each other). */
export interface ApiOpdVisit {
  benVisitID?: number;
  visitDate?: string;
  visitNo?: number | null;
  visitCode?: number | null;
  visitReason?: string | null;
  visitCategory?: string | null;
  chiefComplaints: ApiChiefComplaint[];
  drugs: ApiPrescribedDrug[];
  prescriptions: ApiPrescription[];
}

/** OpdNoteDetails (older OPD records): one row per note. */
export interface ApiOpdNote {
  opdID?: number;
  recordedOn?: string | null;
  chiefComplaint: string | null;
  medication: string | null;
  dosage?: string | null;
  frequency: string | null;
  duration: string | null;
  notes: string | null;
}

/** One entry of the beneficiary response's `visits` list (feeds the visit dropdown). */
export interface ApiVisit {
  visitCode: number;
  /** ISO date-time of the visit. */
  visitDate: string;
  vanID?: number | null;
}

export interface ApiBeneficiaryDetail {
  caseID: number;
  /**
   * May the logged-in doctor edit the assessment of this visit? The single source of truth for
   * read-only vs editable: the page follows it and does not derive it from anything else.
   */
  draftEditable?: boolean;
  /** Every visit of the beneficiary (the visit dropdown's source). */
  visits?: ApiVisit[];
  /** The visit this response is for (the latest one unless a visitCode was asked for). */
  visitCode?: number | null;
  profile: ApiProfile;
  screenings: ApiScreening[];
  generalExaminations: ApiGeneralExamination[];
  vitals: ApiVital[];
  anthropometry: ApiAnthropometry[];
  opdVisits: ApiOpdVisit[];
  opdNotes: ApiOpdNote[];
  appTests: ApiAppTest[];
  deviceOrders: ApiDeviceOrder[];
  tbSuspected: ApiTbSuspected[];
  tbConfirmed: ApiTbConfirmed[];
}

/** One entry of the visit dropdown: a visit the beneficiary has records for. */
export interface VisitOption {
  /** null: a visit the records mention without a visitCode (e.g. an older test); it cannot be opened. */
  visitCode: number | null;
  /** ISO date of the visit. */
  visitDate: string;
}

export interface CaseListItem {
  /** Case id (one per beneficiary in this module). */
  id: string;
  amritId: string;
  nikshayId?: string;
  name: string;
  age: number;
  gender: Gender;
  pregnant: boolean;
  guardianRelation: 'HoF' | 'Father' | 'Husband';
  guardianName: string;
  /** 10 digits; the backend default 9999999999 means "not provided". */
  phone: string;
  areaType: AreaType;
  village: string;
  /** When the case entered the module (drives sorting + dashboard time filter). */
  listedOn: string;
  listingReason: ListingReason;
  status: CaseStatus;
  pendingType?: PendingType;
  hasDraft: boolean;
  /** Re-review case where new NAAT/CXR evidence arrived since the last assessment. */
  hasNewEvidence: boolean;
  tbSymptomStatus: TbSymptomStatus;
  cxrStatus: CxrStatus;
  naatStatus: NaatStatus;
  cxrAvailable: boolean;
  /** Latest assigned outcome, if any. */
  outcome?: Outcome;
  advice: Advice[];
  /** Count of submitted (non-draft) assessments. */
  assessmentCount: number;
}

export interface ChiefComplaint {
  complaint: string;
  medication?: string;
  frequency?: string;
  duration?: string;
  remarks?: string;
}

export interface FieldNote {
  text: string;
  author: string;
  role: string;
  date: string;
}

export interface ClinicalSummary {
  weightKg?: number;
  heightCm?: number;
  bmi?: number;
  temperatureF?: number;
  pulse?: number;
  systolic?: number;
  diastolic?: number;
  randomBloodSugar?: number;
  chiefComplaints: ChiefComplaint[];
  /** Only symptoms/history answered "Yes" at screening (PRD). Empty => "Asymptomatic". */
  tbSymptoms: string[];
  /** Only signs recorded as "Present" (PRD). */
  clinicalSigns: string[];
  riskFactors: string[];
  hivStatus: string;
  fieldNotes: FieldNote[];
  tbScreeningDate: string;
}

export interface Diagnostics {
  cxr: {
    /** Absent when CXR was not conducted. */
    result?: string;
    date?: string;
    notConductedReason?: string;
    imageUrl?: string;
    aiReportUrl?: string;
  };
  naat: { result?: string; date?: string; notConductedReason?: string };
  cyTb?: string;
  liquidCulture?: string;
}

/**
 * A region the specialist marked on the CXR (box / oval / arrow) with a comment.
 * `shape` is the viewer library's own annotation object, stored verbatim so it restores exactly.
 */
export interface ImageAnnotation {
  id: string;
  /** Drawing tool that made the shape, e.g. RectangleROI. */
  tool: string;
  comment: string;
  author: string;
  /** ISO timestamp of the last edit. */
  updatedAt: string;
  shape: Record<string, unknown>;
}

export const MAX_ANNOTATION_COMMENT_LENGTH = 300;

/** File format of a document. All three share the same annotation structure. */
export type DocumentFormat = 'DICOM' | 'PNG' | 'JPEG';

/** The marks on one document (image). `documentID` is the `imageID` the backend ties them to. */
export interface ImageMarks {
  documentID: number;
  annotations: ImageAnnotation[];
}

/** {@link ImageMarks} plus what the viewer knows about the document. */
export interface DocumentAnnotations extends ImageMarks {
  /** e.g. XRAY_CHEST */
  documentType: string;
  format: DocumentFormat;
  annotations: ImageAnnotation[];
}

/**
 * One entry of `cxrAnnotations` in the assessment draft / submit body: the marks on one image. The
 * backend adds who made them and when. `note` is free text about the image (not captured yet) and
 * `dicom` is reserved - both null.
 */
export interface CxrAnnotationRequest {
  /** The document the marks are drawn on (`documentID` of the image). */
  imageID: number;
  dicom: null;
  note: string | null;
  annotations: Pick<ImageAnnotation, 'id' | 'tool' | 'comment' | 'shape'>[];
}

export interface AssessmentPayload {
  /** yyyy-mm-dd */
  assessmentDate: string;
  cxrQualityAdequate: boolean | null;
  interpretationOptions: string[];
  interpretationText: string;
  notes: string;
  outcome: Outcome | null;
  advice: Advice[];
  otherInvestigationDetails: string;
  remarks: string;
}

export interface AssessmentRecord extends AssessmentPayload {
  id: string;
  /** 1-based visit number the backend assigned on submit. */
  visitNo?: number;
  specialistName: string;
  specialistType: string;
  submittedAt: string;
}

/**
 * One saved assessment of the visit (a draft or a submitted one), for the form's "which assessment"
 * dropdown. The list is sorted newest first by the API's `lastSavedAt`; the first one is the default.
 */
export interface AssessmentVersion {
  id: string;
  draft: boolean;
  /** `lastSavedAt`, else the submit time / assessment date when the API left it out. */
  lastSavedAt: string;
  specialistName: string;
  payload: AssessmentPayload;
  /** The submitted assessment's details (who / when); null for a draft. */
  record: AssessmentRecord | null;
}

/**
 * Everything the beneficiary page shows. Built from the detail API (see beneficiary-detail.mapper.ts),
 * so unlike {@link CaseListItem} the identity fields may be missing (e.g. no age recorded).
 */
export interface Case extends Omit<
  CaseListItem,
  | 'age'
  | 'gender'
  | 'guardianRelation'
  | 'guardianName'
  | 'areaType'
  | 'listingReason'
  | 'phone'
  | 'village'
  | 'nikshayId'
> {
  age: number | null;
  gender: string;
  guardianRelation: string | null;
  guardianName: string | null;
  areaType: string | null;
  listingReason?: ListingReason;
  phone: string | null;
  village: string | null;
  nikshayId?: string | null;
  /** Registration details (DOB, address, occupation ...). */
  profile?: ApiProfile;
  /** May the logged-in doctor edit the assessment now? (they hold the review lock, case not completed) */
  draftEditable: boolean;
  /** Who has the case in review, if anyone. */
  lock: CaseLock | null;
  summary: ClinicalSummary;
  diagnostics: Diagnostics;
  /** Submitted visits, oldest first. */
  assessments: AssessmentRecord[];
  /** Every saved assessment of the visit (drafts too), newest first by `lastSavedAt`. */
  assessmentVersions: AssessmentVersion[];
  /** Stored marks per image (documentID): the open draft's, or the latest submitted assessment's. */
  savedMarks: Record<number, ImageAnnotation[]>;
  /** The visit the page shows; sent as `visitCode` with the assessment draft / submit. */
  visitCode: number | null;
  /** Every visit the beneficiary has, newest first (the first one is the default). */
  visits: VisitOption[];
  /** Lab / imaging orders of the visit; the CXR viewer lists one tag per order. */
  deviceOrders: ApiDeviceOrder[];
  draft?: AssessmentPayload;
}

export const NO_PHONE = '9999999999';

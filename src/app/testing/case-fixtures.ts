import { Case } from '../core/models/case.model';

/**
 * A complete beneficiary-page `Case` for unit tests. It is built fresh per test and only ever used
 * by specs - the app has no mock backend and serves no sample data.
 */
export function buildCase(over: Partial<Case> = {}): Case {
  return {
    id: '1',
    amritId: '100000001',
    nikshayId: null,
    name: 'TEST BENEFICIARY',
    age: 40,
    gender: 'Female',
    pregnant: false,
    guardianRelation: 'Husband',
    guardianName: 'TEST GUARDIAN',
    phone: '9000000000',
    areaType: null,
    village: 'Test Village',
    listedOn: '2026-11-17T10:00:00',
    status: 'pending',
    pendingType: 'initial',
    hasDraft: false,
    hasNewEvidence: false,
    tbSymptomStatus: 'symptomatic',
    cxrStatus: 'abnormal',
    naatStatus: 'negative',
    cxrAvailable: true,
    advice: [],
    assessmentCount: 0,
    summary: {
      chiefComplaints: [],
      tbSymptoms: ['Cough > 2 weeks'],
      clinicalSigns: [],
      riskFactors: [],
      hivStatus: 'Negative',
      fieldNotes: [],
      tbScreeningDate: '2026-11-10T00:00:00',
    },
    diagnostics: {
      cxr: { result: 'Abnormal', date: '2026-11-12T10:00:00' },
      naat: { result: 'Negative', date: '2026-11-13T10:00:00' },
    },
    assessments: [],
    assessmentVersions: [],
    savedMarks: {},
    visitCode: null,
    visits: [],
    deviceOrders: [],
    draftEditable: false,
    lock: null,
    ...over,
  };
}

/** Has a chest X-ray on file. */
export const caseWithCxr = (): Case => buildCase();

/** No chest X-ray (e.g. pregnant): the CXR-specific fields do not apply. */
export const caseWithoutCxr = (): Case =>
  buildCase({
    id: '3',
    pregnant: true,
    cxrAvailable: false,
    cxrStatus: 'not-done',
    diagnostics: { cxr: { notConductedReason: 'Pregnancy' }, naat: {} },
  });

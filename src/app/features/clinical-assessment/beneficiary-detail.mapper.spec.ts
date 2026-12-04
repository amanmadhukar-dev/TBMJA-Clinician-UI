import { ApiBeneficiaryDetail, ApiGeneralExamination } from '../../core/models/case.model';
import {
  humanize,
  orderTypeLabel,
  parseRiskFactors,
  riskLabel,
  toCase,
} from './beneficiary-detail.mapper';

const address = {
  addressLine1: 'Test Village',
  addressLine2: null,
  addressLine3: null,
  village: 'Test Village',
  subDistrict: 'Test District',
  district: 'Test District',
  state: 'Test State',
  pinCode: '000000',
};

/** The synthetic GET clinicalAssessment/case/54/beneficiary response (data): real shape, made-up values. */
const REAL: ApiBeneficiaryDetail = {
  caseID: 54,
  profile: {
    benRegID: 1000001,
    beneficiaryID: 100000000001,
    nikshayID: null,
    title: null,
    firstName: 'ASHA TEST',
    middleName: null,
    lastName: 'PATIENT',
    fullName: 'ASHA TEST PATIENT',
    gender: 'FEMALE',
    dateOfBirth: '1990-01-01',
    age: 28,
    maritalStatus: 'Married',
    fatherName: null,
    motherName: null,
    spouseName: 'RAVI PATIENT',
    headOfFamilyRelation: null,
    education: null,
    occupation: 'Private Employee',
    religion: null,
    community: 'SC',
    residentialArea: null,
    preferredPhone: '9000000001',
    otherPhones: [],
    email: null,
    currentAddress: address,
    permanentAddress: address,
    registeredOn: '2026-09-18T16:03:57',
  },
  screenings: [
    {
      screeningID: 694,
      visitDate: '2026-09-18T00:00:00',
      vanID: 409,
      visitCode: 10040902693306,
      symptomatic: null,
      coughMoreThan2Weeks: false,
      feverMoreThan2Weeks: false,
      bloodInSputum: false,
      weightLoss: false,
      nightSweats: false,
      riseOfFever: false,
      lossOfAppetite: false,
      chestPain: null,
      shortnessOfBreath: null,
      fatigue: null,
      failureToGainWeight: null,
      decreasedActivityOrPlayfulness: null,
      otherSymptoms: null,
      historyOfTb: false,
      tbInLastFiveYears: null,
      takingAntiTbDrugs: false,
      familyMemberWithTb: false,
      contactWithTbPatient: null,
      tobaccoUser: null,
      diabetic: null,
      keyPopulationRiskFactors:
        '["PREGNANCY","CONTACT_OF_KNOWN_TB_PATIENTS","COPD","COVID_RECOVERED_PATIENTS"]',
      hivStatus: 'POSITIVE',
    },
  ],
  generalExaminations: [],
  vitals: [],
  anthropometry: [],
  opdVisits: [],
  opdNotes: [],
  appTests: [
    {
      testID: 536,
      visitDate: '2026-09-18T16:19:21',
      referredForChestXray: null,
      chestXrayDenialReason: null,
      chestXrayDenialReasonOther: null,
      chestXrayConducted: null,
      chestXrayNotConductedReason: null,
      chestXrayNotConductedReasonOther: null,
      chestXrayResult: null,
      xrayState: null,
      naatConducted: true,
      naatNotConductedReason: null,
      naatNotConductedReasonOther: null,
      naatResult: null,
      naatState: 'PENDING',
      liquidCultureResult: null,
      recordedOn: '2026-09-18T16:18:21',
    },
  ],
  deviceOrders: [
    {
      orderID: 1946,
      orderType: 'MTB',
      status: 'COMPLETED',
      orderedOn: '2026-09-18T16:18:19.543516',
      results: [
        {
          resultType: 'MTB',
          resultSummary: 'TB Negative',
          xrayState: null,
          naatState: 'NEGATIVE',
          receivedOn: '2026-09-18T16:19:19.258254',
        },
      ],
      documents: [
        {
          documentID: 129,
          documentType: 'MTB_REPORT',
          assetType: 'REPORT',
          contentType: 'application/pdf',
          fileName: 'truenat-report-100000000001-580601-MTB.pdf',
          available: false,
        },
      ],
    },
  ],
  tbSuspected: [
    {
      suspectedID: 562,
      visitDate: '2026-09-18T16:19:21',
      visitLabel: 'Visit 1',
      sputumTestResult: 'TB Negative',
      chestXrayResult: null,
      liquidCultureResult: null,
      tbConfirmed: false,
    },
  ],
  tbConfirmed: [],
};

const EXAM: ApiGeneralExamination = {
  pulseRate: null,
  systolicBp: null,
  diastolicBp: null,
  randomBloodSugar: null,
  pallor: null,
  icterus: null,
  cyanosis: null,
  clubbing: null,
  lymphadenopathy: null,
  oedema: null,
  hivStatus: null,
  keyPopulationRiskFactors: null,
};

describe('toCase (real beneficiary response)', () => {
  const c = toCase(REAL);

  it('maps identity and contact', () => {
    expect(c.id).toBe('54');
    expect(c.name).toBe('ASHA TEST PATIENT');
    expect(c.amritId).toBe('100000000001');
    expect(c.age).toBe(28);
    expect(c.gender).toBe('Female');
    expect(c.phone).toBe('9000000001');
    expect(c.village).toBe('Test Village');
    expect(c.areaType).toBeNull();
  });

  it('derives the guardian from the spouse (a wife has a Husband)', () => {
    expect(c.guardianRelation).toBe('Husband');
    expect(c.guardianName).toBe('RAVI PATIENT');
  });

  it('builds the clinical summary from the latest screening', () => {
    expect(c.summary.tbSymptoms).toEqual([]); // every flag is false / null -> asymptomatic
    expect(c.summary.riskFactors).toEqual([
      'Pregnancy',
      'Contact of known TB patients',
      'COPD',
      'COVID recovered patients',
    ]);
    expect(c.summary.hivStatus).toBe('Positive');
    expect(c.summary.tbScreeningDate).toBe('2026-09-18T00:00:00');
    expect(c.pregnant).toBeTrue();
  });

  it('prefers the completed device NAAT result over the stale PENDING app record', () => {
    expect(c.diagnostics.naat.result).toBe('Negative');
    expect(c.naatStatus).toBe('negative');
  });

  it('does not let a NOT_DONE device NAAT row override the app result', () => {
    const order = REAL.deviceOrders[0];
    const notDone = toCase({
      ...REAL,
      deviceOrders: [
        {
          ...order,
          results: [
            { ...order.results[0], naatState: 'NOT_DONE', receivedOn: '2026-10-01T00:00:00' },
          ],
        },
      ],
      appTests: [{ ...REAL.appTests[0], naatResult: 'NEGATIVE' }],
    });
    expect(notDone.diagnostics.naat.result).toBe('Negative');
    expect(notDone.diagnostics.naat.date).toBe(REAL.appTests[0].visitDate);
  });

  it('dates the CXR result with the source that supplied it', () => {
    const order = REAL.deviceOrders[0];
    const device = toCase({
      ...REAL,
      deviceOrders: [
        {
          ...order,
          results: [
            {
              ...order.results[0],
              xrayState: 'ABNORMAL',
              naatState: null,
              receivedOn: '2026-09-19T10:00:00',
            },
          ],
        },
      ],
    });
    expect(device.diagnostics.cxr.result).toBe('Abnormal');
    expect(device.diagnostics.cxr.date).toBe('2026-09-19T10:00:00');
    const app = toCase({
      ...REAL,
      appTests: [{ ...REAL.appTests[0], chestXrayConducted: true, chestXrayResult: 'NORMAL' }],
    });
    expect(app.diagnostics.cxr.date).toBe(REAL.appTests[0].visitDate);
  });

  it('has no CXR result or image, so the CXR is not "available"', () => {
    expect(c.diagnostics.cxr.result).toBeUndefined();
    expect(c.diagnostics.cxr.imageUrl).toBeUndefined();
    expect(c.cxrAvailable).toBeFalse();
  });

  it('keeps the registration profile for the details section', () => {
    expect(c.profile?.occupation).toBe('Private Employee');
    expect(c.profile?.dateOfBirth).toBe('1990-01-01');
  });

  it('defaults to pending / initial with no past work when the API carries no status', () => {
    expect(c.status).toBe('pending');
    expect(c.pendingType).toBe('initial');
    expect(c.assessments).toEqual([]);
    expect(c.draft).toBeUndefined();
  });

  it('does not invent a date listed when the list did not provide one', () => {
    expect(c.listedOn).toBe('');
  });

  it('takes status and date listed from the list context', () => {
    const rr = toCase(REAL, {
      status: 'PENDING_RE_REVIEW',
      listedOn: '2026-11-26T17:19:41',
      hasNewEvidence: true,
    });
    expect(rr.status).toBe('pending');
    expect(rr.pendingType).toBe('re-review');
    expect(rr.hasNewEvidence).toBeTrue();
    expect(rr.listedOn).toBe('2026-11-26T17:19:41');
    const done = toCase(REAL, { status: 'COMPLETED' });
    expect(done.status).toBe('completed');
    expect(done.pendingType).toBeUndefined();
  });

  it('lists only "Yes" symptoms and appends free-text ones', () => {
    const s = {
      ...REAL.screenings[0],
      coughMoreThan2Weeks: true,
      nightSweats: true,
      otherSymptoms: true,
      otherSymptomsDetails: 'Hoarse voice',
    };
    const sym = toCase({ ...REAL, screenings: [s] }).summary.tbSymptoms;
    expect(sym).toEqual(['Cough > 2 weeks', 'Night sweats', 'Hoarse voice']);
  });

  it('reports a CXR result when one exists, and why it was not conducted otherwise', () => {
    const t = REAL.appTests[0];
    const done = toCase({
      ...REAL,
      appTests: [{ ...t, chestXrayConducted: true, chestXrayResult: 'ABNORMAL' }],
    });
    expect(done.diagnostics.cxr.result).toBe('Abnormal');
    expect(done.cxrAvailable).toBeTrue();
    expect(done.cxrStatus).toBe('abnormal');

    const no = toCase({
      ...REAL,
      appTests: [
        {
          ...t,
          chestXrayConducted: false,
          chestXrayNotConductedReason: 'Pregnant',
          chestXrayNotConductedReasonOther: 'Advised by MO',
        },
      ],
    });
    expect(no.diagnostics.cxr.notConductedReason).toBe('Pregnant - Advised by MO');
    expect(no.diagnostics.cxr.result).toBeUndefined();
  });
});

describe('Clinical Summary field mapping', () => {
  const withData = (over: Partial<ApiBeneficiaryDetail>) => toCase({ ...REAL, ...over }).summary;

  it('weight / height / BMI come from anthropometry[0]', () => {
    const s = withData({ anthropometry: [{ weightKg: 62.5, heightCm: 168, bmi: 22.1 }] });
    expect([s.weightKg, s.heightCm, s.bmi]).toEqual([62.5, 168, 22.1]);
  });

  it('temperature comes from vitals[0]', () => {
    const v = {
      temperature: 99.1,
      pulseRate: null,
      systolicBp: null,
      diastolicBp: null,
      bloodGlucoseRandom: null,
    };
    expect(withData({ vitals: [v] }).temperatureF).toBe(99.1);
  });

  it('pulse, BP and random sugar come from generalExaminations[0] ...', () => {
    const g = { ...EXAM, pulseRate: 78, systolicBp: 120, diastolicBp: 80, randomBloodSugar: 105 };
    const s = withData({ generalExaminations: [g] });
    expect([s.pulse, s.systolic, s.diastolic, s.randomBloodSugar]).toEqual([78, 120, 80, 105]);
  });

  it('... and fall back to vitals[0] when the examination did not record them', () => {
    const v = {
      temperature: null,
      pulseRate: 90,
      systolicBp: 130,
      diastolicBp: 85,
      bloodGlucoseRandom: 140,
    };
    const s = withData({ vitals: [v], generalExaminations: [] });
    expect([s.pulse, s.systolic, s.diastolic, s.randomBloodSugar]).toEqual([90, 130, 85, 140]);
  });

  it('prefers the examination over vitals when both have a value', () => {
    const v = {
      temperature: null,
      pulseRate: 90,
      systolicBp: null,
      diastolicBp: null,
      bloodGlucoseRandom: null,
    };
    expect(withData({ vitals: [v], generalExaminations: [{ ...EXAM, pulseRate: 70 }] }).pulse).toBe(
      70,
    );
  });

  it('leaves values undefined (shown as a dash) when nothing was recorded', () => {
    const s = withData({});
    expect([s.weightKg, s.temperatureF, s.pulse, s.systolic, s.randomBloodSugar]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('chief complaints and drugs come from every OPD visit, remarks from its prescriptions', () => {
    const s = withData({
      opdVisits: [
        {
          // the API sends the duration as a number with a separate unit
          chiefComplaints: [{ complaint: 'Cough', duration: 3, unitOfDuration: 'Weeks' }],
          drugs: [
            {
              drugName: 'Paracetamol',
              strength: '500 mg',
              frequency: 'TDS',
              duration: '5',
              durationUnit: 'Days',
            },
          ],
          prescriptions: [{ remarks: 'Review in a week' }],
        },
      ],
    });
    expect(s.chiefComplaints).toEqual([
      { complaint: 'Cough', duration: '3 Weeks' },
      {
        complaint: '',
        medication: 'Paracetamol 500 mg',
        frequency: 'TDS',
        duration: '5 Days',
      },
      { complaint: '', remarks: 'Review in a week' },
    ]);
  });

  it('older opdNotes become one row each', () => {
    const s = withData({
      opdNotes: [
        {
          chiefComplaint: 'Fever',
          medication: 'Dolo',
          frequency: 'BD',
          duration: '3 days',
          notes: 'Old note',
        },
      ],
    });
    expect(s.chiefComplaints).toEqual([
      {
        complaint: 'Fever',
        medication: 'Dolo',
        frequency: 'BD',
        duration: '3 days',
        remarks: 'Old note',
      },
    ]);
  });

  it('is empty (so the page says "Nothing Relevant Reported") when there are no visits or notes', () => {
    expect(withData({}).chiefComplaints).toEqual([]);
    expect(
      withData({
        opdVisits: [
          {
            chiefComplaints: [{ complaint: '  ', duration: null }],
            drugs: [],
            prescriptions: [{ remarks: null }],
          },
        ],
      }).chiefComplaints,
    ).toEqual([]);
  });

  it('clinical signs list only the findings that say Present (any case)', () => {
    const s = withData({
      generalExaminations: [
        {
          ...EXAM,
          pallor: 'Present',
          icterus: 'Absent',
          cyanosis: 'present',
          clubbing: null,
          lymphadenopathy: 'Absent',
          oedema: 'Present',
        },
      ],
    });
    expect(s.clinicalSigns).toEqual(['Pallor', 'Cyanosis', 'Oedema']);
  });

  it("risk factors use the screening list, else the examination's comma-separated text", () => {
    const none = { ...REAL.screenings[0], keyPopulationRiskFactors: null };
    const fromExam = withData({
      screenings: [none],
      generalExaminations: [{ ...EXAM, keyPopulationRiskFactors: 'Smoker, DIABETES, ' }],
    });
    expect(fromExam.riskFactors).toEqual(['Smoker', 'Diabetes']);
    const both = withData({
      generalExaminations: [{ ...EXAM, keyPopulationRiskFactors: 'Smoker' }],
    });
    expect(both.riskFactors).toContain('Pregnancy'); // screening wins
    expect(both.riskFactors).not.toContain('Smoker');
  });

  it('HIV status comes from the screening, else the examination', () => {
    expect(withData({}).hivStatus).toBe('Positive');
    const none = { ...REAL.screenings[0], hivStatus: null };
    expect(
      withData({ screenings: [none], generalExaminations: [{ ...EXAM, hivStatus: 'NEGATIVE' }] })
        .hivStatus,
    ).toBe('Negative');
    expect(withData({ screenings: [none] }).hivStatus).toBe('Unknown');
  });

  it('uses the FIRST element of each list as the current record', () => {
    const first = {
      ...REAL.screenings[0],
      visitDate: '2026-09-18T00:00:00',
      coughMoreThan2Weeks: true,
    };
    const second = {
      ...REAL.screenings[0],
      visitDate: '2026-10-30T00:00:00',
      coughMoreThan2Weeks: false,
    };
    const s = withData({ screenings: [first, second] });
    expect(s.tbSymptoms).toEqual(['Cough > 2 weeks']);
    expect(s.tbScreeningDate).toBe('2026-09-18T00:00:00');
  });
});

describe('mapper helpers', () => {
  it('humanizes enum-like values', () => {
    expect(humanize('NOT_DONE')).toBe('Not done');
    expect(humanize('NEGATIVE')).toBe('Negative');
    expect(humanize(null)).toBeUndefined();
  });
  it('parses the JSON-string risk factors and survives bad input', () => {
    expect(parseRiskFactors('["A","B"]')).toEqual(['A', 'B']);
    expect(parseRiskFactors('not json')).toEqual([]);
    expect(parseRiskFactors(null)).toEqual([]);
  });
  it('labels unknown risk codes readably', () => {
    expect(riskLabel('SOMETHING_NEW')).toBe('Something New');
    expect(riskLabel('HIV_POSITIVE')).toBe('HIV Positive');
  });
});

describe('editing rules (draftEditable) and saved assessments', () => {
  const draft = {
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
    outcome: 'INCONCLUSIVE',
    adviceNaat: true,
    adviceRepeatCxr: false,
    adviceReferHigherCentre: false,
    adviceOtherInvestigations: true,
    otherInvestigationDetails: 'CBC and ESR',
    remarks: null,
    resultingStatus: null,
    submittedAt: null,
    lastSavedAt: '2026-11-27T18:20:00',
  };
  const mine = { byDoctor: 'chetan03', mine: true, lockedUntil: '2026-11-28T18:20:00' };
  const other = { byDoctor: 'Dr X', mine: false, lockedUntil: '2026-11-28T18:20:00' };

  it("the beneficiary response's draftEditable is the only rule (true / false)", () => {
    expect(toCase({ ...REAL, draftEditable: true }).draftEditable).toBeTrue();
    expect(toCase({ ...REAL, draftEditable: false }).draftEditable).toBeFalse();
  });

  it('nothing else makes the case editable: not the lock, not the assessments call, not the status', () => {
    expect(toCase(REAL, { inReview: mine }).draftEditable).toBeFalse(); // no key = read-only
    expect(
      toCase({ ...REAL, draftEditable: false }, { inReview: mine }, [draft as never]).draftEditable,
    ).toBeFalse();
    expect(
      toCase({ ...REAL, draftEditable: true }, { status: 'COMPLETED', inReview: other })
        .draftEditable,
    ).toBeTrue(); // the server said so
  });

  it('keeps who holds the lock', () => {
    expect(toCase(REAL, { inReview: other }).lock).toEqual(other);
    expect(toCase(REAL, {}).lock).toBeNull();
  });

  it('keeps "no CXR" (null) distinct from an image rated inadequate (false)', () => {
    const noCxr = { ...draft, cxrAvailable: false, cxrQualityAdequate: null };
    expect(toCase(REAL, {}, [noCxr as never]).draft?.cxrQualityAdequate).toBeNull();
    const bad = { ...draft, cxrQualityAdequate: false };
    expect(toCase(REAL, {}, [bad as never]).draft?.cxrQualityAdequate).toBeFalse();
  });

  it('prefills the same draft the version list shows first, even without lastSavedAt', () => {
    const older = {
      ...draft,
      assessmentID: 20,
      lastSavedAt: '2026-12-01T09:00:00',
      clinicalNotes: 'older',
    };
    const newer = {
      ...draft,
      assessmentID: 21,
      lastSavedAt: undefined,
      assessmentDate: '2026-12-02',
      clinicalNotes: 'newer',
    };
    const c = toCase(REAL, {}, [older as never, newer as never]);
    expect(c.draft?.notes).toBe('newer');
    expect(c.assessmentVersions[0].id).toBe('21');
  });

  it('turns the saved draft into form values (advice flags -> advice list)', () => {
    const c = toCase(REAL, {}, [draft as never]);
    expect(c.hasDraft).toBeTrue();
    expect(c.draft).toEqual({
      assessmentDate: '2026-11-27',
      cxrQualityAdequate: true,
      interpretationOptions: [],
      interpretationText: 'Right upper zone opacity',
      notes: 'Cough for 3 weeks',
      outcome: 'inconclusive',
      advice: ['naat', 'other'],
      otherInvestigationDetails: 'CBC and ESR',
      remarks: '',
    });
  });

  it('has no draft when the API says draft: null', () => {
    const c = toCase(REAL, {}, { draft: null });
    expect(c.draft).toBeUndefined();
    expect(c.hasDraft).toBeFalse();
  });

  it('lists only submitted assessments as previous visits', () => {
    const submitted = {
      ...draft,
      assessmentID: 9,
      draft: false,
      visitNo: 1,
      submittedAt: '2026-11-20T10:00:00',
      outcome: 'NORMAL',
      adviceNaat: false,
      adviceOtherInvestigations: false,
    };
    const c = toCase(REAL, {}, { draft, assessments: [submitted, draft] });
    expect(c.assessments.length).toBe(1);
    expect(c.assessments[0]).toEqual(
      jasmine.objectContaining({
        id: '9',
        visitNo: 1,
        specialistName: 'chetan03',
        specialistType: 'Medical Officer (MO)',
        outcome: 'normal',
        submittedAt: '2026-11-20T10:00:00',
      }),
    );
    expect(c.assessmentCount).toBe(1);
  });

  it('reads the real flat-list response: latest draft prefills, submitted visits fill the dropdown (oldest first)', () => {
    const v2 = {
      ...draft,
      assessmentID: 8,
      draft: false,
      visitNo: 2,
      outcome: 'NORMAL',
      submittedAt: '2026-11-20T10:00:00',
    };
    const v1 = {
      ...draft,
      assessmentID: 5,
      draft: false,
      visitNo: 1,
      outcome: 'NORMAL',
      submittedAt: '2026-11-10T10:00:00',
    };
    const c = toCase(
      REAL,
      { status: 'PENDING_RE_REVIEW', inReview: { byDoctor: 'x', mine: true, lockedUntil: null } },
      [draft, v2, v1],
    );
    expect(c.assessments.map((a) => a.visitNo)).toEqual([1, 2]);
    expect(c.draft?.notes).toBe('Cough for 3 weeks');
    expect(c.hasDraft).toBeTrue();
  });
});

describe('toCase with missing record lists', () => {
  it('maps a beneficiary whose lists are null or absent (no records of that kind)', () => {
    const sparse = {
      ...REAL,
      screenings: null,
      generalExaminations: null,
      vitals: undefined,
      anthropometry: null,
      opdVisits: null,
      opdNotes: null,
      appTests: null,
      deviceOrders: [
        { orderID: 1, orderType: 'MTB', status: 'DONE', orderedOn: '2026-11-01', results: null },
      ],
      tbSuspected: null,
      tbConfirmed: null,
      profile: { ...REAL.profile, age: null, dateOfBirth: null },
    } as unknown as ApiBeneficiaryDetail;
    const c = toCase(sparse);
    expect(c.id).toBe(String(REAL.caseID));
    expect(c.summary.tbSymptoms).toEqual([]);
    expect(c.cxrStatus).toBe('not-done');
  });
});

describe('real values seen in the API (case 7)', () => {
  const c = toCase({
    ...REAL,
    screenings: [
      {
        ...REAL.screenings[0],
        symptomatic: 'Yes',
        coughMoreThan2Weeks: true,
        otherSymptoms: true,
        otherSymptomsDetails: 'Night pain in the chest for 2 weeks',
        keyPopulationRiskFactors: 'None of the above',
        hivStatus: 'Non-reactive',
      },
    ],
    generalExaminations: [{ ...EXAM, keyPopulationRiskFactors: 'None of the above' }],
    opdVisits: [
      {
        chiefComplaints: [{ complaint: 'Cough', duration: 3, unitOfDuration: 'Weeks' }],
        drugs: [],
        prescriptions: [],
      },
    ],
  } as unknown as ApiBeneficiaryDetail);

  it('does not crash on a numeric chief-complaint duration and appends its unit', () => {
    expect(c.summary.chiefComplaints[0]).toEqual({ complaint: 'Cough', duration: '3 Weeks' });
  });

  it('lists the other-symptom text, not "true"', () => {
    expect(c.summary.tbSymptoms).toContain('Night pain in the chest for 2 weeks');
    expect(c.summary.tbSymptoms).not.toContain(true as unknown as string);
  });

  it('"None of the above" is no risk factor', () => {
    expect(c.summary.riskFactors).toEqual([]);
  });

  it('symptomatic "Yes" -> symptomatic, "No" -> asymptomatic', () => {
    expect(c.tbSymptomStatus).toBe('symptomatic');
    const no = toCase({
      ...REAL,
      screenings: [{ ...REAL.screenings[0], symptomatic: 'No', coughMoreThan2Weeks: false }],
    } as unknown as ApiBeneficiaryDetail);
    expect(no.tbSymptomStatus).toBe('asymptomatic');
  });
});

describe('visits and orders', () => {
  const screening = (visitCode: number, visitDate: string) =>
    ({ ...REAL.screenings[0], visitCode, visitDate }) as ApiBeneficiaryDetail['screenings'][0];

  it('lists every visit newest first and defaults to the response visitCode', () => {
    const c = toCase({
      ...REAL,
      visitCode: 20,
      screenings: [screening(20, '2026-11-29T11:00:00'), screening(10, '2026-10-01T09:00:00')],
      opdVisits: [],
      deviceOrders: [],
      appTests: [],
    });
    expect(c.visits).toEqual([
      { visitCode: 20, visitDate: '2026-11-29T11:00:00' },
      { visitCode: 10, visitDate: '2026-10-01T09:00:00' },
    ]);
    expect(c.visitCode).toBe(20);
  });

  it('falls back to the latest visit when the response has no visitCode', () => {
    const c = toCase({
      ...REAL,
      visitCode: undefined,
      screenings: [screening(10, '2026-10-01T09:00:00'), screening(20, '2026-11-29T11:00:00')],
    });
    expect(c.visitCode).toBe(20);
  });

  it('lists a test recorded without a visitCode as a visit that cannot be opened', () => {
    const c = toCase({
      ...REAL,
      visitCode: 20,
      screenings: [screening(20, '2026-11-29T11:00:00')],
      opdVisits: [],
      deviceOrders: [],
      appTests: [
        { ...REAL.appTests[0], visitCode: null, visitDate: '2026-07-27T11:27:23' },
      ] as ApiBeneficiaryDetail['appTests'],
    });
    expect(c.visits).toEqual([
      { visitCode: 20, visitDate: '2026-11-29T11:00:00' },
      { visitCode: null, visitDate: '2026-07-27T11:27:23' },
    ]);
    expect(c.visitCode).toBe(20);
  });

  it("the dropdown is the response's own visits list (newest first), not derived from the tests", () => {
    const c = toCase({
      ...REAL,
      visitCode: 10040902692847,
      visits: [
        { visitCode: 144, visitDate: '2026-07-01T16:46:34', vanID: null },
        { visitCode: 10040902692847, visitDate: '2026-08-24T11:54:02', vanID: 409 },
        { visitCode: 10000102692322, visitDate: '2026-07-13T12:20:48' },
      ],
      // none of these should add entries
      appTests: [{ ...REAL.appTests[0], visitCode: null, visitDate: '2026-06-24T16:43:51' }],
    });
    expect(c.visits.map((v) => v.visitCode)).toEqual([10040902692847, 10000102692322, 144]);
    expect(c.visits.every((v) => v.visitCode !== null)).toBeTrue();
    expect(c.visitCode).toBe(10040902692847);
  });

  it('keeps the device orders for the viewer tags', () => {
    expect(toCase({ ...REAL, deviceOrders: [] }).deviceOrders).toEqual([]);
  });

  it('formats order types', () => {
    expect(orderTypeLabel('XRAY_CHEST')).toBe('Chest X-ray');
    expect(orderTypeLabel('MTB')).toBe('MTB');
    expect(orderTypeLabel('LIQUID_CULTURE')).toBe('Liquid Culture');
  });
});

describe('stored marks from the assessments call', () => {
  const mark = (id: string) => ({
    id,
    tool: 'RectangleROI',
    comment: 'c',
    authorUserID: 1,
    author: 'Dr X',
    updatedAt: '2026-12-01T15:39:14',
    shape: { data: {} },
  });
  const draft = (over: object) =>
    ({
      assessmentID: 1,
      visitNo: null,
      draft: true,
      assessmentDate: '2026-12-01',
      doctorUserID: 1,
      doctorName: 'x',
      specialistType: 'MEDICAL_OFFICER',
      cxrAvailable: true,
      cxrQualityAdequate: true,
      cxrInterpretation: null,
      clinicalNotes: null,
      outcome: null,
      adviceNaat: false,
      adviceRepeatCxr: false,
      adviceReferHigherCentre: false,
      adviceOtherInvestigations: false,
      otherInvestigationDetails: null,
      remarks: null,
      resultingStatus: null,
      submittedAt: null,
      lastSavedAt: null,
      ...over,
    }) as never;

  it("an open case gets its draft's marks per image", () => {
    const c = toCase(REAL, { status: 'PENDING_INITIAL' }, [
      draft({
        cxrAnnotations: [
          { imageID: 132, annotations: [mark('a')] },
          { imageID: 140, annotations: [mark('b'), mark('c')] },
        ],
      }),
    ]);
    expect(Object.keys(c.savedMarks)).toEqual(['132', '140']);
    expect(c.savedMarks[140].map((m) => m.id)).toEqual(['b', 'c']);
    expect(c.savedMarks[132][0].author).toBe('Dr X');
  });

  it("a completed case shows its latest submitted assessment's marks", () => {
    const c = toCase(REAL, { status: 'COMPLETED' }, [
      draft({
        draft: false,
        visitNo: 1,
        cxrAnnotations: [{ imageID: 1, annotations: [mark('old')] }],
      }),
      draft({
        assessmentID: 2,
        draft: false,
        visitNo: 2,
        cxrAnnotations: [{ imageID: 2, annotations: [mark('new')] }],
      }),
    ]);
    expect(Object.keys(c.savedMarks)).toEqual(['2']);
  });

  it('a re-review (no draft yet) shows the marks of the previous submitted assessment', () => {
    const c = toCase(REAL, { status: 'PENDING_RE_REVIEW' }, [
      draft({
        draft: false,
        visitNo: 1,
        cxrAnnotations: [{ imageID: 138, annotations: [mark('prev')] }],
      }),
    ]);
    expect(c.savedMarks[138].map((m) => m.id)).toEqual(['prev']);
  });

  it('on a re-review the open draft replaces the previous marks image by image', () => {
    const c = toCase(REAL, { status: 'PENDING_RE_REVIEW' }, [
      draft({
        assessmentID: 1,
        draft: false,
        visitNo: 1,
        cxrAnnotations: [
          { imageID: 138, annotations: [mark('old138')] },
          { imageID: 140, annotations: [mark('old140')] },
        ],
      }),
      draft({ assessmentID: 2, cxrAnnotations: [{ imageID: 138, annotations: [mark('new138')] }] }),
    ]);
    expect(c.savedMarks[138].map((m) => m.id)).toEqual(['new138']);
    expect(c.savedMarks[140].map((m) => m.id)).toEqual(['old140']);
  });

  it('no marks when the assessment has none', () => {
    expect(toCase(REAL, { status: 'PENDING_INITIAL' }, [draft({})]).savedMarks).toEqual({});
    expect(toCase(REAL).savedMarks).toEqual({});
  });
});

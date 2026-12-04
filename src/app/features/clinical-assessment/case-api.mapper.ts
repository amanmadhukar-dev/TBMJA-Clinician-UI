import { ApiCase, CaseCardItem } from '../../core/models/case.model';

/** "NO_CXR_HIGH_RISK" -> "No Cxr High Risk" (fallback for values we have no label for). */
const titleCase = (v: string) =>
  v
    .toLowerCase()
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');

const REASON_LABELS: Record<string, string> = {
  ABNORMAL_CXR: 'Abnormal CXR',
  NO_CXR_HIGH_RISK: 'No CXR · high risk',
  CHILD: 'Child',
};

export const reasonLabel = (reason: string) => REASON_LABELS[reason] ?? titleCase(reason);

/** Maps one API case to the beneficiary card's view model. */
export function toCardItem(c: ApiCase): CaseCardItem {
  const b = c.beneficiary;
  return {
    id: String(c.caseID),
    name: b.fullName,
    age: b.age,
    gender: b.gender ? titleCase(b.gender) : '',
    amritId: String(b.beneficiaryID),
    nikshayId: b.nikshayID,
    guardianRelation: b.relation,
    guardianName: b.relativeName,
    phone: b.phone,
    village: b.village,
    areaType: b.areaType ? titleCase(b.areaType) : null,
    camp: c.camp?.vanName ?? null,
    status: c.status,
    listedOn: c.dateListed,
    daysWaiting: c.daysWaiting,
    reasons: (c.reasons ?? []).map(reasonLabel),
    hasNewEvidence: c.newEvidence,
    inReview: c.inReview?.inReview
      ? {
          byDoctor: c.inReview.byDoctor,
          mine: c.inReview.mine,
          lockedUntil: c.inReview.lockedUntil,
        }
      : null,
    symptoms: c.indicators.symptoms,
    xray: c.indicators.xray,
    naat: c.indicators.naat,
    cxrAvailable: c.indicators.xray !== 'NOT_DONE',
  };
}

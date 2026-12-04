import { periodRange, toDashboard, toVillages } from './dashboard.util';

const cell = (n: number, percent: number | null = null) => ({ n, percent });
const bd = (pregnant: unknown = cell(1)) => ({
  male: cell(1),
  female: cell(2),
  transgender: cell(0),
  sexUnknown: cell(1),
  children: cell(1),
  adults: cell(2),
  elderly: cell(1),
  ageUnknown: cell(0),
  pregnant,
});

describe('dashboard mapping (real response shape)', () => {
  it('maps indicators, wrapped outcome/advice rows and the flat breakdown', () => {
    const d = toDashboard({
      referred: { total: cell(10), breakdown: bd(cell(2)) },
      assessed: { total: cell(4, 40), breakdown: bd() },
      pendingInitial: { total: cell(5), breakdown: bd(null) },
      pendingReReview: { total: cell(1), breakdown: bd(null) },
      outcomes: [{ outcome: 'NORMAL', cases: { total: cell(3, 75), breakdown: bd() } }],
      cxrImagesReviewed: { imagesAvailable: 8, reviewed: cell(2, 25) },
      anyAdvice: { total: cell(2, 20), breakdown: bd(null) },
      advice: [{ advice: 'REPEAT_CXR', cases: { total: cell(1, 10), breakdown: bd(null) } }],
    });
    expect(d.referred.n).toBe(10);
    expect(d.referred.pct).toBeNull();
    expect(d.referred.breakdown.pregnant).toEqual({ yes: 2, no: 8 });
    expect(d.assessed.pct).toBe(40);
    expect(d.assessed.breakdown.sex).toEqual({ male: 1, female: 2, transgender: 0, unknown: 1 });
    expect(d.assessed.breakdown.age.adults).toBe(2);
    expect(d.pendingInitial.breakdown.pregnant).toEqual({ yes: 0, no: 0 });
    expect(d.outcomes.find((o) => o.outcome === 'normal')?.n).toBe(3);
    expect(d.outcomes.find((o) => o.outcome === 'normal')?.pct).toBe(75);
    expect(d.outcomes.find((o) => o.outcome === 'inconclusive')?.n).toBe(0);
    expect(d.cxrReviewed).toEqual({ reviewed: 2, available: 8, pct: 25 });
    expect(d.advice.find((a) => a.advice === 'repeat-cxr')?.pct).toBe(10);
    expect(d.advice.find((a) => a.advice === 'naat')?.n).toBe(0);
  });

  it('handles an empty response', () => {
    const d = toDashboard(null);
    expect(d.referred.n).toBe(0);
    expect(d.cxrReviewed.pct).toBeNull();
  });

  it('computes whole-day ranges, both days included', () => {
    const now = new Date(2026, 10, 30, 15, 0);
    expect(periodRange('today', now)).toEqual({ fromDate: '2026-11-30', toDate: '2026-11-30' });
    expect(periodRange('7d', now)).toEqual({ fromDate: '2026-11-24', toDate: '2026-11-30' });
    expect(periodRange('30d', now)).toEqual({ fromDate: '2026-11-01', toDate: '2026-11-30' });
    expect(periodRange('month', now)).toEqual({ fromDate: '2026-11-01', toDate: '2026-11-30' });
  });

  it('maps and sorts villages', () => {
    expect(
      toVillages([
        { villageID: 2, villageName: 'Zed' },
        { villageID: 1, villageName: 'Amar' },
      ]).map((v) => v.villageName),
    ).toEqual(['Amar', 'Zed']);
  });
});

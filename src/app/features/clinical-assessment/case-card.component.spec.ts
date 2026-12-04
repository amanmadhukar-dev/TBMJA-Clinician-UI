import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiCase } from '../../core/models/case.model';
import { toCardItem } from './case-api.mapper';
import { CaseCardComponent } from './case-card.component';

const apiCase = (newEvidence: boolean, over: Partial<ApiCase> = {}): ApiCase => ({
  caseID: 7,
  status: 'PENDING_RE_REVIEW',
  dateListed: '2026-11-26T17:19:41',
  daysWaiting: 1,
  camp: null,
  reasons: [],
  newEvidence,
  openRetests: [],
  inReview: { inReview: false, byDoctor: null, mine: false, lockedUntil: null },
  beneficiary: {
    benRegID: 1,
    beneficiaryID: 2,
    nikshayID: null,
    fullName: 'SUNITA GUNN',
    age: 30,
    gender: 'FEMALE',
    relativeName: null,
    relation: null,
    phone: null,
    village: null,
    areaType: null,
  },
  indicators: { symptoms: 'SYMPTOMATIC', xray: 'ABNORMAL', naat: 'NEGATIVE' },
  ...over,
});

function render(newEvidence: boolean) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(CaseCardComponent);
  fixture.componentRef.setInput('item', toCardItem(apiCase(newEvidence)));
  fixture.detectChanges();
  const tag = [...(fixture.nativeElement as HTMLElement).querySelectorAll('span')].find((s) =>
    s.textContent?.includes('New Evidence'),
  );
  return { tag };
}

describe('CaseCardComponent "New Evidence" tag', () => {
  it('shows a green tag when the API says newEvidence is true', () => {
    const { tag } = render(true);
    expect(tag).toBeTruthy();
    expect(tag!.textContent!.trim()).toBe('New Evidence');
    expect(tag!.className).toContain('--success-subtle');
    expect(tag!.className).toContain('--success-emphasis');
  });

  it('shows nothing when newEvidence is false', () => {
    expect(render(false).tag).toBeUndefined();
  });
});

describe('CaseCardComponent "Mark in review"', () => {
  function renderWith(over: Partial<ApiCase>, marking = false) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(CaseCardComponent);
    fixture.componentRef.setInput('item', toCardItem(apiCase(false, over)));
    fixture.componentRef.setInput('marking', marking);
    const emitted: string[] = [];
    fixture.componentInstance.markInReview.subscribe((id) => emitted.push(id));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const button = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Mark in review'),
    );
    return { el, button, emitted };
  }

  it('is offered on a pending case nobody is reviewing', () => {
    expect(renderWith({}).button).toBeTruthy();
  });

  it('is not offered on a completed case', () => {
    expect(renderWith({ status: 'COMPLETED' }).button).toBeUndefined();
  });

  const lock = { inReview: true, byDoctor: 'Dr. A', mine: false, lockedUntil: null };

  it('is not offered when another doctor already has it in review', () => {
    const { button, el } = renderWith({ inReview: lock });
    expect(button).toBeUndefined();
    expect(el.textContent).toContain('In review by Dr. A');
  });

  it('is not offered when you already have it in review', () => {
    const { button, el } = renderWith({ inReview: { ...lock, mine: true } });
    expect(button).toBeUndefined();
    expect(el.textContent).toContain('In review by you');
  });

  it('emits the case id and does not navigate', () => {
    const { button, emitted } = renderWith({});
    button!.click();
    expect(emitted).toEqual(['7']);
  });

  it('is not nested inside the card link (a link cannot contain a button)', () => {
    const { button } = renderWith({});
    expect(button!.closest('a')).toBeNull();
  });

  it('is disabled while the call is running', () => {
    const { button } = renderWith({}, true);
    expect(
      button!.hasAttribute('disabled') || button!.getAttribute('aria-disabled') === 'true',
    ).toBeTrue();
  });

  it('shows until when the claim lasts, with the date', () => {
    const { el } = renderWith({
      inReview: {
        inReview: true,
        byDoctor: 'Dr. A',
        mine: true,
        lockedUntil: '2026-11-27T18:30:00',
      },
    });
    expect(el.textContent).toContain('until 27 Nov, 6:30 PM');
  });

  it('masks the name, the guardian name and the phone', () => {
    const { el } = renderWith({
      beneficiary: {
        ...apiCase(false).beneficiary,
        fullName: 'SUNITA GUNN',
        relativeName: 'TESTONE ONE',
        relation: 'Husband',
        phone: '8707070070',
      },
    });
    const text = el.textContent!;
    expect(text).toContain('S***** G***');
    expect(text).toContain('******0070');
    expect(text).not.toContain('SUNITA');
    expect(text).not.toContain('TESTONE');
    expect(text).not.toContain('8707070070');
  });
});

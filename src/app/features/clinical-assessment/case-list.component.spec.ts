import { CaseCardComponent } from './case-card.component';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { ApiCase, CaseCounts, CaseListPage, CaseListRequest } from '../../core/models/case.model';
import { CaseListComponent } from './case-list.component';
import { CasesService } from './cases.service';

const COUNTS: CaseCounts = {
  total: 57,
  pending: 57,
  pendingInitial: 55,
  pendingReReview: 2,
  reReviewWithNewEvidence: 0,
  inReview: 0,
  completed: 0,
};

const apiCase = (id: number, name: string, xray = 'ABNORMAL'): ApiCase => ({
  caseID: id,
  status: 'PENDING_INITIAL',
  dateListed: '2026-11-26T17:19:41',
  daysWaiting: 1,
  camp: { vanID: 409, vanName: 'Stop TB Camp 409' },
  reasons: ['ABNORMAL_CXR'],
  newEvidence: false,
  openRetests: [],
  inReview: { inReview: false, byDoctor: null, mine: false, lockedUntil: null },
  beneficiary: {
    benRegID: id,
    beneficiaryID: 1000 + id,
    nikshayID: null,
    fullName: name,
    age: 30,
    gender: 'MALE',
    relativeName: null,
    relation: null,
    phone: null,
    village: 'Lewai',
    areaType: null,
  },
  indicators: { symptoms: 'SYMPTOMATIC', xray, naat: 'NEGATIVE' },
});

function setup(
  page: CaseListPage,
  section: 'all' | 'cxr' = 'all',
  mark: () => Observable<unknown> = () => of(null),
) {
  const requests: CaseListRequest[] = [];
  const marked: string[] = [];
  let countsCalls = 0;
  const countsAsked: boolean[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: CasesService,
        useValue: {
          counts: (aiInvalidCxr: boolean) => {
            countsAsked.push(aiInvalidCxr);
            countsCalls++;
            return of(COUNTS);
          },
          markInReview: (id: string) => {
            marked.push(id);
            return mark();
          },
          listCases: (r: CaseListRequest) => {
            requests.push(r);
            return of(page);
          },
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(CaseListComponent);
  fixture.componentRef.setInput('section', section);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const text = () => el.textContent!.replace(/\s+/g, ' ');
  return { fixture, el, text, requests, marked, countsAsked, countsCalls: () => countsCalls };
}

describe('CaseListComponent (server-driven)', () => {
  const page: CaseListPage = {
    cases: [apiCase(1, 'SUNITA GUNN'), apiCase(2, 'RAM NARAYAN', 'NOT_DONE')],
    page: 0,
    size: 20,
    total: 57,
  };

  it('asks the server for the default view: pending / initial / oldest first / page 1', () => {
    const { requests } = setup(page);
    expect(requests[0]).toEqual({
      tab: 'PENDING',
      type: 'INITIAL',
      sort: 'DATE_LISTED_OLDEST',
      vanID: null,
      aiInvalidCxr: false,
      search: null,
      page: 0,
      size: 20,
    });
  });

  it('renders the beneficiaries and the paging summary from the response total', () => {
    const { el, text } = setup(page);
    expect(el.querySelectorAll('app-case-card').length).toBe(2);
    expect(text()).toContain('S***** G***');
    expect(text()).not.toContain('SUNITA');
    expect(text()).toContain('Showing 1–2 of 57');
    expect(text()).toContain('Page 1 of 3');
  });

  it('shows the tab numbers from the counts API', () => {
    const { text } = setup(page);
    expect(text()).toContain('Pending 57');
    expect(text()).toContain('Completed 0');
    expect(text()).toContain('Initial (55)');
    expect(text()).toContain('Re-review (2)');
  });

  it('requests the completed tab newest first, without a type', () => {
    const { fixture, requests } = setup(page);
    fixture.componentRef.setInput('tab', 'completed');
    fixture.detectChanges();
    expect(requests.at(-1)).toEqual(
      jasmine.objectContaining({ tab: 'COMPLETED', type: null, sort: 'DATE_LISTED_NEWEST' }),
    );
  });

  it('page size: 5 / 10 / 20 in a dropdown, sent as `size`, pages follow the size', () => {
    const { fixture, requests, el, text } = setup(page);
    expect(el.querySelector('z-select[aria-labelledby="page-size-label"]')).toBeTruthy();
    fixture.componentRef.setInput('size', '5');
    fixture.detectChanges();
    expect(requests.at(-1)).toEqual(jasmine.objectContaining({ size: 5, page: 0 }));
    expect(text()).toContain('Page 1 of 12'); // 57 / 5
    fixture.componentRef.setInput('size', '10');
    fixture.componentRef.setInput('page', '2');
    fixture.detectChanges();
    expect(requests.at(-1)).toEqual(jasmine.objectContaining({ size: 10, page: 1 }));
    expect(text()).toContain('Showing 11–12 of 57');
  });

  it("hands the current filters to every card, for the detail page's Back link", () => {
    const { fixture } = setup(page);
    fixture.componentRef.setInput('tab', 'pending');
    fixture.componentRef.setInput('sort', 'name');
    fixture.componentRef.setInput('page', '2');
    fixture.componentRef.setInput('size', '10');
    fixture.componentRef.setInput('q', 'ram');
    fixture.detectChanges();
    const card = fixture.debugElement.query(By.directive(CaseCardComponent))
      .componentInstance as CaseCardComponent;
    expect(card.listQuery()).toEqual({
      tab: 'pending',
      sort: 'name',
      page: '2',
      size: '10',
      q: 'ram',
    });
  });

  it('an unsupported size in the URL falls back to 20', () => {
    const { fixture, requests } = setup(page);
    fixture.componentRef.setInput('size', '1000');
    fixture.detectChanges();
    expect(requests.at(-1)).toEqual(jasmine.objectContaining({ size: 20 }));
  });

  it('sends the page (0-based), sort and search from the URL', () => {
    const { fixture, requests } = setup(page);
    fixture.componentRef.setInput('page', '3');
    fixture.componentRef.setInput('sort', 'name');
    fixture.componentRef.setInput('q', '  sunita ');
    fixture.detectChanges();
    expect(requests.at(-1)).toEqual(
      jasmine.objectContaining({ page: 2, sort: 'NAME_AZ', search: 'sunita' }),
    );
  });

  it('Clinical Assessment sends aiInvalidCxr: false to the list and to the counts API', () => {
    const { requests, countsAsked } = setup(page);
    expect(requests[0]).toEqual(jasmine.objectContaining({ aiInvalidCxr: false }));
    expect(countsAsked).toEqual([false]);
  });

  it('CXR Assessment sends aiInvalidCxr: true to the list and to the counts API', () => {
    const { requests, countsAsked, text } = setup(page, 'cxr');
    expect(requests[0]).toEqual(jasmine.objectContaining({ aiInvalidCxr: true }));
    expect(countsAsked).toEqual([true]);
    expect(text()).toContain('CXR Assessment');
  });

  it('"Mark in review" calls the API, then reloads the page and the tab numbers', () => {
    const { fixture, el, requests, marked, countsCalls } = setup(page);
    const before = requests.length;
    const countsBefore = countsCalls();
    const btn = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Mark in review'),
    )!;
    btn.click();
    fixture.detectChanges(); // lets the reload effect run
    expect(marked).toEqual(['1']);
    expect(requests.length).toBe(before + 1);
    expect(countsCalls()).toBe(countsBefore + 1);
  });

  it('does not reload when marking fails (the error popup explains it)', () => {
    const { fixture, el, requests, marked } = setup(page, 'all', () =>
      throwError(() => new Error('nope')),
    );
    const before = requests.length;
    [...el.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Mark in review'))!
      .click();
    fixture.detectChanges();
    expect(marked.length).toBe(1);
    expect(requests.length).toBe(before);
    // the button comes back so the doctor can try again
    expect(
      [...el.querySelectorAll('button')].some((b) => b.textContent?.includes('Mark in review')),
    ).toBeTrue();
  });
});

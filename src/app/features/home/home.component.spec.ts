import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { CaseCounts } from '../../core/models/case.model';
import { CasesService } from '../clinical-assessment/cases.service';
import { HomeComponent } from './home.component';

// Exactly the data from GET clinicalAssessment/counts.
const COUNTS: CaseCounts = {
  total: 57,
  pending: 57,
  pendingInitial: 57,
  pendingReReview: 0,
  reReviewWithNewEvidence: 0,
  inReview: 0,
  completed: 0,
};

const CXR_COUNTS: CaseCounts = { ...COUNTS, total: 9, pending: 6, completed: 3 };

function render(counts: (aiInvalidCxr: boolean) => Observable<CaseCounts>) {
  const asked: boolean[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      // No `list` here on purpose: the Home page must not call the (non-existent) cases/list.
      {
        provide: CasesService,
        useValue: {
          counts: (aiInvalidCxr: boolean) => {
            asked.push(aiInvalidCxr);
            return counts(aiInvalidCxr);
          },
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(HomeComponent);
  fixture.detectChanges();
  const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  // "<badge or -> | <title> | <subtitle>"
  const cards = () =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')].map(
      (a) =>
        `${text(a.querySelector('span'))} | ${text(a.querySelector('h2'))} | ${text(a.querySelector('p'))}`,
    );
  return { cards, asked };
}

const both = (aiInvalidCxr: boolean) => of(aiInvalidCxr ? CXR_COUNTS : COUNTS);

describe('HomeComponent cards', () => {
  it('shows each card from its own counts', () => {
    const { cards } = render(both);
    expect(cards()[0]).toBe('57 | Clinical Assessment | 57 pending · 0 completed');
    expect(cards()[1]).toBe('9 | CXR Assessment | 6 pending · 3 completed');
  });

  it('asks the counts API with aiInvalidCxr false for Clinical Assessment and true for CXR', () => {
    const { asked } = render(both);
    expect(asked).toEqual([false, true]);
  });

  it('keeps a card on Loading… when only its counts call fails', () => {
    const { cards } = render((x) => (x ? throwError(() => new Error('down')) : of(COUNTS)));
    expect(cards()[0]).toContain('57 pending');
    expect(cards()[1]).toContain('Loading…');
  });
});

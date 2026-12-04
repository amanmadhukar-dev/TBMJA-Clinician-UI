import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CaseCounts } from '../../core/models/case.model';
import { CasesService } from '../clinical-assessment/cases.service';
import { SECTIONS, Section } from '../clinical-assessment/sections';

/** PRD Home cards: "Clinical Assessment" (+ the CXR list) (the full list has a count badge = Pending + Completed from the counts API). */
@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">Home</h1>
    <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      @for (c of cards(); track c.key) {
        <a
          [routerLink]="c.path"
          class="group relative block rounded-lg border bg-card p-6 shadow-sm transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          <span
            class="absolute right-4 top-4 min-w-8 rounded-full bg-primary px-2.5 py-1 text-center text-sm font-semibold text-primary-foreground"
            [attr.aria-label]="c.total === null ? 'Loading count' : c.total + ' beneficiaries'"
            >{{ c.total ?? '–' }}</span
          >
          <div class="grid size-11 place-items-center rounded-lg bg-primary/10 text-primary">
            <svg
              class="size-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              aria-hidden="true"
            >
              <path
                d="M9 12h6M12 9v6M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1z"
                stroke-linecap="round"
              />
            </svg>
          </div>
          <h2 class="mt-4 text-lg font-semibold">{{ c.title }}</h2>
          <p class="mt-1 text-sm text-muted-foreground">
            @if (c.pending !== null) {
              {{ c.pending }} pending · {{ c.completed }} completed
            } @else {
              Loading…
            }
          </p>
        </a>
      }
    </div>
  `,
})
export class HomeComponent {
  private readonly cases = inject(CasesService);
  private readonly counts = signal<Partial<Record<Section, CaseCounts>>>({});

  /**
   * One card per list section, each with the server's totals
   * (GET clinicalAssessment/counts?aiInvalidCxr=false|true).
   */
  protected readonly cards = computed(() =>
    (Object.keys(SECTIONS) as Section[]).map((key) => {
      const n = this.counts()[key];
      return {
        key,
        path: SECTIONS[key].path,
        title: SECTIONS[key].title,
        pending: n?.pending ?? null,
        completed: n?.completed ?? null,
        total: n?.total ?? null,
      };
    }),
  );

  constructor() {
    // The interceptor already shows an error popup if a call fails.
    for (const key of Object.keys(SECTIONS) as Section[]) {
      this.cases.counts(SECTIONS[key].aiInvalidCxr).subscribe({
        next: (c) => this.counts.update((all) => ({ ...all, [key]: c })),
        error: () => undefined,
      });
    }
  }
}

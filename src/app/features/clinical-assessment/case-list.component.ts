import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { toast } from 'ngx-sonner';
import { ZardButtonComponent } from 'Common-UI/v2/ui/button';
import { ZardFormImports } from 'Common-UI/v2/ui/form';
import { ZardInputDirective } from 'Common-UI/v2/ui/input';
import { ZardSelectImports } from 'Common-UI/v2/ui/select';
import { Subject, catchError, debounceTime, filter, of, switchMap, tap } from 'rxjs';
import {
  ApiCaseSort,
  CaseCounts,
  CaseListPage,
  CaseListRequest,
  PendingType,
} from '../../core/models/case.model';
import { toCardItem } from './case-api.mapper';
import { CaseCardComponent } from './case-card.component';
import { CasesService } from './cases.service';
import { SECTIONS, Section, sectionOf } from './sections';

type Tab = 'pending' | 'completed';
type Sort = 'oldest' | 'newest' | 'name';

/** Rows per page the user can pick; the first page load uses {@link DEFAULT_PAGE_SIZE}. */
export const PAGE_SIZES = [5, 10, 20] as const;
export const DEFAULT_PAGE_SIZE = 20;
const SORT_TO_API: Record<Sort, ApiCaseSort> = {
  oldest: 'DATE_LISTED_OLDEST',
  newest: 'DATE_LISTED_NEWEST',
  name: 'NAME_AZ',
};

/**
 * Clinical Assessment line listing (PRD):
 *  tabs Pending / Completed; Pending split into Initial / Re-review;
 *  sort: Date listed oldest first | newest first | Name A-Z;
 *  defaults: Pending -> oldest first, Completed -> newest first.
 *
 * Filtering, sorting, search and paging are done by the server (POST clinicalAssessment/list);
 * the tab numbers come from GET clinicalAssessment/counts. Tab / sub-tab / sort / page / search
 * live in the URL so the view survives refresh and Back.
 */
@Component({
  selector: 'app-case-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CaseCardComponent,
    RouterLink,
    ZardButtonComponent,
    ZardFormImports,
    ZardInputDirective,
    ZardSelectImports,
  ],
  templateUrl: './case-list.component.html',
  // Block-level so the pagination bar can stick to the bottom of the window.
  host: { class: 'block' },
})
export class CaseListComponent {
  private readonly service = inject(CasesService);
  private readonly router = inject(Router);

  /** Route data: which Home card this list was opened from. */
  readonly section = input<Section>('all');
  protected readonly def = computed(() => SECTIONS[sectionOf(this.section())]);

  // Query params (bound by the router)
  readonly tab = input<string | undefined>(undefined);
  readonly type = input<string | undefined>(undefined);
  readonly sort = input<string | undefined>(undefined);
  readonly page = input<string | undefined>(undefined);
  readonly size = input<string | undefined>(undefined);
  readonly q = input<string | undefined>(undefined);

  protected readonly activeTab = computed<Tab>(() =>
    this.tab() === 'completed' ? 'completed' : 'pending',
  );
  protected readonly activeType = computed<PendingType>(() =>
    this.type() === 're-review' ? 're-review' : 'initial',
  );
  protected readonly activeSort = computed<Sort>(() => {
    const s = this.sort();
    if (s === 'oldest' || s === 'newest' || s === 'name') return s;
    return this.activeTab() === 'completed' ? 'newest' : 'oldest';
  });
  /** 1-based, as shown to the user. */
  protected readonly activePage = computed(() => Math.max(1, Math.floor(Number(this.page())) || 1));
  /** Rows per page (query param `size`); anything but 5 / 10 / 20 falls back to the default. */
  protected readonly pageSize = computed(() => {
    const n = Number(this.size());
    return (PAGE_SIZES as readonly number[]).includes(n) ? n : DEFAULT_PAGE_SIZE;
  });
  protected readonly pageSizes = PAGE_SIZES;
  /** The list's current URL filters, handed to the detail page so "Back" returns to this exact view. */
  protected readonly listQuery = computed(() => {
    const all = {
      tab: this.tab(),
      type: this.type(),
      sort: this.sort(),
      page: this.page(),
      size: this.size(),
      q: this.q(),
    };
    return Object.fromEntries(Object.entries(all).filter(([, v]) => !!v)) as Record<string, string>;
  });
  protected readonly search = computed(() => (this.q() ?? '').trim().slice(0, 100));

  protected readonly data = signal<CaseListPage | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly counts = signal<CaseCounts | null>(null);
  private readonly reloadTick = signal(0);
  /** caseID whose "Mark in review" call is running. */
  /** Beneficiaries whose "Review" request is in flight (each card tracks its own). */
  protected readonly markingIds = signal<ReadonlySet<string>>(new Set());

  private readonly request = computed<CaseListRequest>(() => ({
    tab: this.activeTab() === 'completed' ? 'COMPLETED' : 'PENDING',
    type:
      this.activeTab() === 'pending'
        ? this.activeType() === 're-review'
          ? 'RE_REVIEW'
          : 'INITIAL'
        : null,
    sort: SORT_TO_API[this.activeSort()],
    vanID: null,
    aiInvalidCxr: this.def().aiInvalidCxr,
    search: this.search() || null,
    page: this.activePage() - 1,
    size: this.pageSize(),
  }));

  protected readonly items = computed(() => (this.data()?.cases ?? []).map(toCardItem));
  protected readonly total = computed(() => this.data()?.total ?? 0);
  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.total() / this.pageSize())),
  );
  protected readonly range = computed(() => {
    const total = this.total();
    if (!total) return null;
    const from = (this.activePage() - 1) * this.pageSize() + 1;
    const onPage = this.data()?.cases.length ?? 0;
    return { from, to: Math.min(total, from + Math.max(onPage, 1) - 1), total };
  });

  protected readonly sortOptions: { value: Sort; label: string }[] = [
    { value: 'oldest', label: 'Date listed (oldest first)' },
    { value: 'newest', label: 'Date listed (newest first)' },
    { value: 'name', label: 'Name (A-Z)' },
  ];

  private readonly typed$ = new Subject<string>();

  constructor() {
    toObservable(computed(() => ({ req: this.request(), tick: this.reloadTick() })))
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.loadFailed.set(false);
        }),
        switchMap(({ req }) =>
          this.service.listCases(req).pipe(
            catchError(() => {
              this.loadFailed.set(true); // 5xx / network errors were already toasted by the interceptor
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        this.loading.set(false);
        if (!page) return;
        this.data.set(page);
        // A search / filter can leave the current page past the end - jump back to page 1.
        if (page.cases.length === 0 && page.total > 0 && this.activePage() > 1) {
          this.go({ page: null });
        }
      });

    // Tab numbers for this section (inputs are set after the constructor, so this runs as an effect).
    effect(() => this.loadCounts());

    // Typing in the search box updates the URL once the user pauses.
    this.typed$
      .pipe(
        debounceTime(300),
        // Compared with what the URL holds now, not the last typed value: after Back the same
        // search must be accepted again, while an unchanged active search is skipped.
        filter((value) => value.trim().slice(0, 100) !== this.search()),
        takeUntilDestroyed(),
      )
      .subscribe((value) => this.go({ q: value.trim() || null, page: null }));
  }

  protected retry(): void {
    this.reloadTick.update((n) => n + 1);
    this.loadCounts();
  }

  /** Claims the beneficiary for review, then refreshes the page and the tab numbers from the server. */
  protected markInReview(caseID: string): void {
    if (this.markingIds().has(caseID)) return;
    const done = () => this.markingIds.update((s) => new Set([...s].filter((id) => id !== caseID)));
    this.markingIds.update((s) => new Set(s).add(caseID));
    this.service.markInReview(caseID).subscribe({
      next: () => {
        done();
        toast.success('Marked as in review');
        this.reloadTick.update((n) => n + 1);
        this.loadCounts();
      },
      error: done, // the error popup already explains why
    });
  }

  private loadCounts(): void {
    this.service
      .counts(this.def().aiInvalidCxr)
      .subscribe({ next: (c) => this.counts.set(c), error: () => undefined });
  }

  protected onSearch(value: string): void {
    this.typed$.next(value);
  }

  protected go(params: {
    tab?: Tab;
    type?: PendingType | null;
    sort?: Sort | null;
    page?: number | null;
    size?: number | null;
    q?: string | null;
  }): void {
    this.router.navigate([], { queryParams: params, queryParamsHandling: 'merge' });
  }

  protected selectTab(tab: Tab): void {
    // Each tab starts from its own default order, sub-tab and first page.
    this.go({ tab, type: tab === 'pending' ? this.activeType() : null, sort: null, page: null });
  }

  protected setSub(type: PendingType): void {
    this.go({ type, page: null });
  }

  /** Page-size dropdown: back to the first page, as the old page numbers no longer line up. */
  protected setPageSize(value: string): void {
    const size = Number(value);
    if (!(PAGE_SIZES as readonly number[]).includes(size) || size === this.pageSize()) return;
    this.go({ size: size === DEFAULT_PAGE_SIZE ? null : size, page: null });
  }

  protected setSort(sort: Sort): void {
    this.go({ sort, page: null });
  }
}

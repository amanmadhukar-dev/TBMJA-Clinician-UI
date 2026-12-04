import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { apiErrorMessage } from '../../core/error/api-error';
import { toast } from 'ngx-sonner';
import {
  AssessmentPayload,
  Case,
  DocumentAnnotations,
  ImageAnnotation,
  ImageMarks,
  NO_PHONE,
  OUTCOME_LABELS,
  VisitOption,
} from '../../core/models/case.model';
import { HasUnsavedChanges } from '../../core/guards/unsaved-changes.guard';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { MaskNamePipe, MaskPhonePipe, maskName } from '../../shared/pipes/mask.pipes';
import { CollapsibleSectionComponent } from '../../shared/components/collapsible-section.component';
import { AssessmentFormComponent } from './assessment-form.component';
import { describeResult, isCompleted, latestXrayExternalOrderId } from './assessment-api.mapper';
import { DraftStatus } from './draft-status';
import { annotationsFingerprint } from './document-format';
import { ListingContext } from './beneficiary-detail.mapper';
import { CasesService } from './cases.service';
import { SECTIONS, Section, sectionOf } from './sections';
import { ClinicalSummaryComponent } from './clinical-summary.component';
import { DiagnosticsComponent } from './diagnostics.component';
import { ZardButtonComponent } from 'Common-UI/v2/ui/button';
import { ZardFormImports } from 'Common-UI/v2/ui/form';
import { ZardSelectImports } from 'Common-UI/v2/ui/select';

/**
 * Beneficiary screen (PRD): three collapsible sections - Clinical Summary,
 * Diagnostics & CXR viewer, Clinical Assessment Form. Everything above the form is read-only.
 */
const shortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

@Component({
  selector: 'app-case-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    MaskNamePipe,
    MaskPhonePipe,
    RouterLink,
    CollapsibleSectionComponent,
    ClinicalSummaryComponent,
    DiagnosticsComponent,
    AssessmentFormComponent,
    ZardButtonComponent,
    ZardFormImports,
    ZardSelectImports,
  ],
  templateUrl: './case-detail.component.html',
})
export class CaseDetailComponent implements HasUnsavedChanges {
  /** Route param `:id`. */
  readonly id = input.required<string>();
  /** Route data: the list section this beneficiary was opened from (Back / post-submit return there). */
  readonly section = input<Section>('all');
  protected readonly def = computed(() => SECTIONS[sectionOf(this.section())]);

  private readonly service = inject(CasesService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly form = viewChild(AssessmentFormComponent);

  protected readonly c = signal<Case | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly saving = signal(false);
  protected readonly reviewing = signal(false);

  /** Every visit of the beneficiary, newest first. Kept from the first (unfiltered) load. */
  private readonly visits = signal<VisitOption[]>([]);
  /** The visit the doctor picked; null until they pick one, so the first calls carry no visitCode. */
  private readonly pickedVisit = signal<number | null>(null);
  protected readonly switchingVisit = signal(false);
  /** Visit dropdown entries: "Visit (29 Nov 2026)". */
  protected readonly visitOptions = computed(() =>
    this.visits().map((v) => ({
      value: v.visitCode === null ? `no-code-${v.visitDate}` : String(v.visitCode),
      label: `Visit (${shortDate(v.visitDate)})`,
      // Without a visitCode the visit cannot be requested, so it is listed but not selectable.
      disabled: v.visitCode === null,
    })),
  );
  /** The visit code stored for the page: the picked one, else the latest the API answered for. */
  protected readonly selectedVisitCode = computed(
    () => this.pickedVisit() ?? this.c()?.visitCode ?? null,
  );
  /** A completed case shows its latest submitted assessment, read-only. */
  protected readonly submittedAssessment = computed(() => this.c()?.assessments.at(-1) ?? null);
  /** Which message the assessment section shows: editable / needs-review / locked-other. */
  protected readonly lockState = computed(() => {
    const c = this.c();
    if (!c || c.status !== 'pending') return null;
    if (c.draftEditable) return 'editable' as const;
    return c.lock && !c.lock.mine ? ('locked-other' as const) : ('needs-review' as const);
  });
  /** State of the background draft save, shown in the page's action bar. */
  protected readonly draftStatus = signal<DraftStatus>({ state: 'idle' });
  protected readonly draftError = computed(() => {
    const d = this.draftStatus();
    return d.state === 'error' ? d.message : '';
  });
  private draftSub: Subscription | null = null;
  private submittedOk = false;
  /** Marks per document as last stored (by Save draft / Submit in this session). */
  private readonly savedMarks = signal<Record<number, ImageAnnotation[]>>({});
  /** Marks per document the doctor has touched since the page opened. */
  private readonly workMarks = signal<Record<number, DocumentAnnotations>>({});
  /** Bumped to make the viewers redraw from the stored marks (Cancel, visit switch). */
  protected readonly marksReset = signal(0);
  /** What the viewers show: the stored marks, overridden by the unsaved edits. */
  protected readonly marksByDoc = computed(() => {
    const shown = { ...this.savedMarks() };
    for (const w of Object.values(this.workMarks())) shown[w.documentID] = w.annotations;
    return shown;
  });
  /** Images whose marks differ from what was last stored. */
  private readonly changedMarks = computed(() => {
    const saved = this.savedMarks();
    return Object.values(this.workMarks()).filter(
      (w) =>
        annotationsFingerprint(w.annotations) !== annotationsFingerprint(saved[w.documentID] ?? []),
    );
  });
  protected readonly annotationsDirty = computed(() => this.changedMarks().length > 0);
  /**
   * Every image's marks, stored and edited alike. The backend replaces the whole set with what a
   * draft / submit carries, so images the doctor did not touch must be sent again or they are lost.
   * An image with no marks is only listed when it had some stored (to clear them).
   */
  private readonly marksToSend = computed<ImageMarks[]>(() => {
    const saved = this.savedMarks();
    const all = new Map<number, ImageAnnotation[]>(
      Object.entries(saved).map(([id, list]) => [Number(id), list]),
    );
    for (const w of Object.values(this.workMarks())) all.set(w.documentID, w.annotations);
    return [...all]
      .filter(([id, list]) => list.length > 0 || (saved[id]?.length ?? 0) > 0)
      .map(([documentID, annotations]) => ({ documentID, annotations }));
  });
  /** Edits not stored yet: the form's or the marks'. */
  protected readonly hasUnsaved = computed(
    () => !!this.form()?.unsaved() || this.annotationsDirty(),
  );

  protected readonly summaryOpen = signal(true);
  protected readonly diagnosticsOpen = signal(true);
  protected readonly formOpen = signal(false);

  protected readonly outcomeLabels = OUTCOME_LABELS;
  protected readonly ageGender = computed(() => {
    const c = this.c();
    if (!c) return '';
    return [c.age === null ? 'Age not recorded' : `${c.age} yrs`, c.gender]
      .filter(Boolean)
      .join(' / ');
  });
  protected readonly area = computed(() =>
    [this.c()?.village, this.c()?.areaType].filter(Boolean).join(' · '),
  );
  protected readonly showPhone = computed(() => !!this.c()?.phone && this.c()?.phone !== NO_PHONE);

  /** Another doctor holds the review lock on this open case (then there is no entry button). */
  protected readonly lockedByOther = computed(() => {
    const c = this.c();
    return c && c.status === 'pending' && c.lock && !c.lock.mine ? c.lock : null;
  });

  /** Label of the entry button (PRD: Start Assessment / Continue Draft / Review New Evidence). */
  protected readonly action = computed(() => {
    const c = this.c();
    if (!c || c.status === 'completed') return null;
    if (c.hasDraft) return 'Continue Draft';
    if (c.hasNewEvidence) return 'Review New Evidence';
    return 'Start Assessment';
  });

  /** Set by the list card (router state) - the detail endpoint doesn't know status / date listed. */
  private readonly listing: ListingContext =
    ((history.state ?? {}) as { listing?: ListingContext }).listing ?? {};

  /** The list's filters at the time of the click (tab, sort, search, page, size); "Back" restores them. */
  protected readonly listQuery: Record<string, string> =
    ((history.state ?? {}) as { listQuery?: Record<string, string> }).listQuery ?? {};

  constructor() {
    queueMicrotask(() => this.load());
  }

  protected load(): void {
    this.loadFailed.set(false);
    this.fetch(null);
  }

  /** Dropdown change: reload the beneficiary and its assessments for that visit. */
  protected selectVisit(value: string): void {
    const code = Number(value);
    if (!Number.isFinite(code) || code === this.selectedVisitCode() || this.switchingVisit())
      return;
    if (!this.hasUnsavedChanges()) return this.fetch(code);
    this.confirmation
      .confirm(
        'Switch visit?',
        'You have unsaved changes in this assessment. They will be lost if you switch visits.',
        { okText: 'Switch visit' },
      )
      .subscribe((yes) => {
        if (yes) this.fetch(code);
      });
  }

  /** `visitCode` null = the first load / retry: no visitCode is sent. */
  private fetch(visitCode: number | null): void {
    this.switchingVisit.set(visitCode !== null);
    this.service.get(this.id(), this.listing, visitCode).subscribe({
      next: (c) => {
        // A visit-filtered answer may list only that visit; the dropdown keeps the full list.
        if (visitCode === null) this.visits.set(c.visits);
        this.pickedVisit.set(visitCode);
        this.discardMarks(c.savedMarks);
        this.draftStatus.set({ state: 'idle' });
        this.c.set({ ...c, visits: this.visits() });
        this.switchingVisit.set(false);
      },
      error: (e) => {
        // HTTP errors already got a popup; this also surfaces a response the mapping could not read.
        console.error('Could not load the beneficiary', e);
        this.switchingVisit.set(false);
        if (!this.c()) this.loadFailed.set(true);
      },
    });
  }

  hasUnsavedChanges(): boolean {
    return !!this.form()?.hasUnsavedChanges() || this.annotationsDirty();
  }

  protected start(): void {
    this.formOpen.set(true);
    setTimeout(() =>
      document.getElementById('assessment')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  }

  protected closeForm(): void {
    this.discardMarks();
    this.formOpen.set(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected onMarks(doc: DocumentAnnotations): void {
    this.workMarks.update((m) => ({ ...m, [doc.documentID]: doc }));
  }

  /** Back to the stored marks (`stored`: replace the stored ones, e.g. when another visit is loaded). */
  private discardMarks(stored?: Record<number, ImageAnnotation[]>): void {
    if (stored) this.savedMarks.set(stored);
    this.workMarks.set({});
    this.marksReset.update((n) => n + 1);
  }

  /**
   * Save draft button: stores what the form holds right now. A second press cancels a save that is
   * still in flight; nothing is saved once a submit is running or has succeeded.
   */
  protected saveDraft(payload: AssessmentPayload): void {
    const c = this.c();
    const visitCode = this.selectedVisitCode();
    if (!c || visitCode === null || this.saving() || this.submittedOk || !c.draftEditable) return;
    this.draftSub?.unsubscribe();
    this.draftStatus.set({ state: 'saving' });
    // One Save draft stores everything: the assessment and the marks that changed (in the same body).
    const sent = this.marksToSend();
    this.draftSub = this.service.saveDraft(c.id, payload, visitCode, sent).subscribe({
      next: (res) => {
        this.markStored(sent);
        this.form()?.markSaved();
        this.draftStatus.set({ state: 'saved', at: new Date() });
        if (!res.draftEditable) this.setEditable(false); // the backend says this doctor can no longer edit
      },
      error: (err: unknown) => {
        // 409: the review lock is no longer this doctor's (expired, or taken by someone else).
        if (err instanceof HttpErrorResponse && err.status === 409) this.setEditable(false);
        this.draftStatus.set({ state: 'error', message: this.errorText(err) });
      },
    });
  }

  private markStored(docs: ImageMarks[]): void {
    this.savedMarks.update((m) => ({
      ...m,
      ...Object.fromEntries(docs.map((d) => [d.documentID, d.annotations])),
    }));
    // Drop an image's unsaved entry only if it still equals what was sent: marks edited while the
    // request was in flight stay as unsaved edits.
    this.workMarks.update((w) => {
      const rest = { ...w };
      for (const d of docs) {
        const work = rest[d.documentID];
        if (
          work &&
          annotationsFingerprint(work.annotations) === annotationsFingerprint(d.annotations)
        )
          delete rest[d.documentID];
      }
      return rest;
    });
  }

  /** The page's Submit button: the form validates itself; when it is invalid, show it. */
  protected onSubmit(): void {
    if (this.form()?.submit() === false && this.c()?.draftEditable) {
      this.formOpen.set(true);
      setTimeout(() =>
        document
          .getElementById('assessment')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      );
    }
  }

  /** Flips the page between editable and read-only (buttons and fields follow). */
  private setEditable(editable: boolean): void {
    this.c.update((c) => (c ? { ...c, draftEditable: editable } : c));
  }

  /** "Review": take the review lock so this doctor may edit; the response says whether editing is now allowed. */
  protected takeReview(): void {
    const c = this.c();
    if (!c || this.reviewing()) return;
    this.reviewing.set(true);
    this.service.markInReview(c.id).subscribe({
      next: () => {
        this.reviewing.set(false);
        toast.success('Marked as in review');
        // The beneficiary call's `draftEditable` decides what the doctor may edit: ask it again.
        this.service.get(this.id(), this.listing, this.pickedVisit()).subscribe({
          next: (fresh) =>
            this.c.update((cur) =>
              cur
                ? {
                    ...cur,
                    draftEditable: fresh.draftEditable,
                    lock: {
                      byDoctor: this.auth.user()?.fullName ?? null,
                      mine: true,
                      lockedUntil: cur.lock?.lockedUntil ?? null,
                    },
                  }
                : cur,
            ),
          error: () => undefined, // the page keeps its state; the popup already explains
        });
      },
      error: () => this.reviewing.set(false), // e.g. 409 "already in review by Dr X": the popup says so
    });
  }

  private errorText(err: unknown): string {
    if (err instanceof HttpErrorResponse) return apiErrorMessage(err);
    return err instanceof Error && err.message ? err.message : 'Please try again.';
  }

  protected submit(payload: AssessmentPayload): void {
    const c = this.c();
    const visitCode = this.selectedVisitCode();
    if (!c) return;
    if (visitCode === null) {
      toast.error('This beneficiary has no visit to submit the assessment against.');
      return;
    }
    this.confirmation
      .confirm(
        'Submit assessment?',
        `This submits ${maskName(c.name)}'s clinical assessment. It cannot be edited afterwards.`,
        { okText: 'Submit' },
      )
      .subscribe((yes) => {
        if (!yes) return;
        this.draftSub?.unsubscribe(); // an in-flight draft save must not land after the submit
        if (this.draftStatus().state === 'saving') this.draftStatus.set({ state: 'idle' });
        this.saving.set(true);
        // Submit stores everything: the assessment and the marks that changed (in the same body).
        const sent = this.marksToSend();
        this.service
          .submitAssessment(
            c.id,
            payload,
            visitCode,
            sent,
            latestXrayExternalOrderId(c.deviceOrders),
          )
          .subscribe({
            next: (res) => {
              this.markStored(sent);
              this.saving.set(false);
              this.submittedOk = true;
              this.form()?.markSaved(); // so the unsaved-changes guard doesn't fire on the redirect below
              toast.success(describeResult(res));
              this.router.navigate([this.def().path], {
                queryParams: isCompleted(res)
                  ? { tab: 'completed' }
                  : { tab: 'pending', type: 're-review' },
              });
            },
            error: () => this.saving.set(false), // the error popup already explains why
          });
      });
  }
}

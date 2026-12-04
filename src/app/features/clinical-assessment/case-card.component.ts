import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CaseCardItem, NO_PHONE } from '../../core/models/case.model';
import { ZardButtonComponent } from 'Common-UI/v2/ui/button';
import { ChipTone, StatusChipComponent } from '../../shared/components/status-chip.component';
import { MaskNamePipe, MaskPhonePipe } from '../../shared/pipes/mask.pipes';

interface Chip {
  text: string;
  tone: ChipTone;
}

/** Beneficiary card in the line listing (PRD "Beneficiary card"). All values are read-only. */
@Component({
  selector: 'app-case-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    DatePipe,
    StatusChipComponent,
    ZardButtonComponent,
    MaskNamePipe,
    MaskPhonePipe,
  ],
  template: `
    <article class="rounded-lg border bg-card shadow-sm transition-shadow hover:shadow-md">
      <a
        [routerLink]="[basePath(), item().id]"
        [state]="{ listing: listing(), listQuery: listQuery() }"
        class="block rounded-lg p-4 focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p class="text-base font-semibold leading-tight">{{ item().name | maskName }}</p>
            <p class="text-sm text-muted-foreground">{{ ageGender() }}</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            @for (r of item().reasons; track r) {
              <span class="rounded-full bg-accent px-2 py-0.5 text-xs font-medium">{{ r }}</span>
            }
            @if (item().hasNewEvidence) {
              <span
                class="rounded-full bg-(--success-subtle) px-2 py-0.5 text-xs font-medium text-(--success-emphasis)"
                >New Evidence</span
              >
            }
            @if (item().inReview; as r) {
              <span class="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
                >{{
                  r.mine
                    ? 'In review by you'
                    : r.byDoctor
                      ? 'In review by ' + r.byDoctor
                      : 'In review'
                }}
                @if (r.lockedUntil) {
                  <span class="font-normal">
                    · until {{ r.lockedUntil | date: 'dd MMM, h:mm a' }}</span
                  >
                }
              </span>
            }
          </div>
        </div>

        <dl class="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt class="mr-1 inline text-muted-foreground">AMRIT ID:</dt>
            <dd class="inline">{{ item().amritId }}</dd>
          </div>
          @if (item().nikshayId) {
            <div>
              <dt class="mr-1 inline text-muted-foreground">Nikshay ID:</dt>
              <dd class="inline">{{ item().nikshayId }}</dd>
            </div>
          }
          @if (item().guardianName) {
            <div>
              <dt class="mr-1 inline text-muted-foreground">
                {{ item().guardianRelation || 'Guardian' }}:
              </dt>
              <dd class="inline">{{ item().guardianName | maskName }}</dd>
            </div>
          }
          @if (showPhone()) {
            <div>
              <dt class="mr-1 inline text-muted-foreground">Phone:</dt>
              <dd class="inline">{{ item().phone | maskPhone }}</dd>
            </div>
          }
          @if (area()) {
            <div>
              <dt class="mr-1 inline text-muted-foreground">Area:</dt>
              <dd class="inline">{{ area() }}</dd>
            </div>
          }
          @if (item().camp) {
            <div>
              <dt class="mr-1 inline text-muted-foreground">Camp:</dt>
              <dd class="inline">{{ item().camp }}</dd>
            </div>
          }
          <div>
            <dt class="mr-1 inline text-muted-foreground">Listed:</dt>
            <dd class="inline">
              {{ item().listedOn | date: 'dd MMM yyyy' }}
              <span class="text-muted-foreground">· {{ waiting() }}</span>
            </dd>
          </div>
        </dl>

        <div class="mt-3 flex flex-wrap gap-2">
          <app-status-chip label="TB Symptoms" [value]="symptoms().text" [tone]="symptoms().tone" />
          <app-status-chip label="CXR" [value]="cxr().text" [tone]="cxr().tone" />
          <app-status-chip label="NAAT" [value]="naat().text" [tone]="naat().tone" />
        </div>
      </a>

      @if (canMarkInReview()) {
        <div class="flex justify-end border-t px-4 py-2">
          <button
            type="button"
            z-button
            zType="outline"
            zSize="sm"
            [zLoading]="marking()"
            [zDisabled]="marking()"
            [attr.aria-label]="'Mark ' + (item().name | maskName) + ' as in review'"
            (click)="markInReview.emit(item().id)"
          >
            Mark in review
          </button>
        </div>
      }
    </article>
  `,
})
export class CaseCardComponent {
  readonly item = input.required<CaseCardItem>();
  /** List section the card belongs to, so opening it stays inside that section. */
  readonly basePath = input('/clinical-assessment');
  /** True while the "Mark in review" call for this card is in flight. */
  readonly marking = input(false);
  /** The list's tab / sort / search / page / size, so the detail page's Back link can restore them. */
  readonly listQuery = input<Record<string, string>>({});
  /** The doctor asked to mark this beneficiary as in review (emits the case id). */
  readonly markInReview = output<string>();

  /** Only open (pending) cases that nobody is already reviewing can be claimed. */
  protected readonly canMarkInReview = computed(
    () => this.item().status.startsWith('PENDING') && !this.item().inReview,
  );

  /** What the detail endpoint doesn't repeat; survives a page refresh (it lives in history.state). */
  protected readonly listing = computed(() => ({
    status: this.item().status,
    listedOn: this.item().listedOn,
    hasNewEvidence: this.item().hasNewEvidence,
    inReview: this.item().inReview,
  }));

  protected readonly ageGender = computed(() => {
    const { age, gender } = this.item();
    return [age === null ? 'Age not recorded' : `${age} yrs`, gender].filter(Boolean).join(' / ');
  });

  protected readonly area = computed(() =>
    [this.item().village, this.item().areaType].filter(Boolean).join(' · '),
  );

  protected readonly waiting = computed(() => {
    const d = this.item().daysWaiting;
    return d <= 0 ? 'listed today' : d === 1 ? '1 day waiting' : `${d} days waiting`;
  });

  /** PRD: hide the number when the backend default 9999999999 is stored. */
  protected readonly showPhone = computed(
    () => !!this.item().phone && this.item().phone !== NO_PHONE,
  );

  protected readonly symptoms = computed<Chip>(() => {
    switch (this.item().symptoms) {
      case 'SYMPTOMATIC':
        return { text: 'Symptomatic', tone: 'danger' };
      case 'ASYMPTOMATIC':
        return { text: 'Asymptomatic', tone: 'success' };
      default:
        return { text: 'Unknown', tone: 'muted' };
    }
  });
  protected readonly cxr = computed<Chip>(() => {
    switch (this.item().xray) {
      case 'ABNORMAL':
        return { text: 'Abnormal', tone: 'danger' };
      case 'NORMAL':
        return { text: 'Normal', tone: 'success' };
      case 'PENDING':
        return { text: 'Pending', tone: 'warning' };
      default:
        return { text: 'Not done', tone: 'muted' };
    }
  });
  protected readonly naat = computed<Chip>(() => {
    switch (this.item().naat) {
      case 'POSITIVE':
        return { text: 'Positive', tone: 'danger' };
      case 'NEGATIVE':
        return { text: 'Negative', tone: 'success' };
      case 'PENDING':
        return { text: 'Pending', tone: 'warning' };
      default:
        return { text: 'Not done', tone: 'muted' };
    }
  });
}

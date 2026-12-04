import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Case } from '../../core/models/case.model';
import { MaskNamePipe } from '../../shared/pipes/mask.pipes';

const NOTHING = 'Nothing Relevant Reported';

/** PRD section A. Everything is read-only and shown only when relevant. */
@Component({
  selector: 'app-clinical-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, MaskNamePipe],
  template: `
    <dl class="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
      <div>
        <dt class="text-xs text-muted-foreground">Date listed</dt>
        <dd>{{ c().listedOn ? (c().listedOn | date: 'dd MMM yyyy') : '–' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">Beneficiary name</dt>
        <dd>{{ c().name | maskName }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">Weight / Height / BMI</dt>
        <dd>{{ v(s().weightKg, 'kg') }} / {{ v(s().heightCm, 'cm') }} / {{ v(s().bmi) }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">Temperature (°F)</dt>
        <dd>
          {{ v(s().temperatureF) }}
          @if (temperatureLabel(); as t) {
            <span
              class="ml-1 rounded-full px-2 py-0.5 text-xs"
              [class]="t === 'Fever' ? 'bg-destructive/10 text-destructive' : 'bg-muted'"
              >{{ t }}</span
            >
          }
        </dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">Pulse rate</dt>
        <dd>{{ v(s().pulse, 'bpm') }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">Systolic / Diastolic BP</dt>
        <dd>{{ v(s().systolic) }} / {{ v(s().diastolic, 'mmHg') }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">Random blood sugar</dt>
        <dd>{{ v(s().randomBloodSugar, 'mg/dL') }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">HIV status</dt>
        <dd>{{ s().hivStatus }}</dd>
      </div>
    </dl>

    <div class="mt-5">
      <h3 class="text-sm font-semibold">Chief complaint / Medication</h3>
      @if (s().chiefComplaints.length) {
        <div class="mt-2 overflow-x-auto rounded-md border">
          <table class="w-full text-left text-sm">
            <thead class="bg-muted text-xs uppercase text-muted-foreground">
              <tr>
                <th class="px-3 py-2">Chief complaint</th>
                <th class="px-3 py-2">Medication advised</th>
                <th class="px-3 py-2">Frequency</th>
                <th class="px-3 py-2">Duration</th>
                <th class="px-3 py-2">Remarks</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              @for (cc of s().chiefComplaints; track $index) {
                <tr>
                  <td class="px-3 py-2">{{ cc.complaint || '–' }}</td>
                  <td class="px-3 py-2">{{ cc.medication || '–' }}</td>
                  <td class="px-3 py-2">{{ cc.frequency || '–' }}</td>
                  <td class="px-3 py-2">{{ cc.duration || '–' }}</td>
                  <td class="px-3 py-2">{{ cc.remarks || '–' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p class="mt-1 text-sm text-muted-foreground">{{ nothing }}</p>
      }
    </div>

    <div class="mt-5 grid gap-5 md:grid-cols-2">
      <div>
        <h3 class="text-sm font-semibold">TB symptoms</h3>
        @if (s().tbSymptoms.length) {
          <ul class="mt-2 flex flex-wrap gap-1.5">
            @for (t of s().tbSymptoms; track t) {
              <li class="rounded-full bg-destructive/10 px-2.5 py-1 text-xs text-destructive">
                {{ t }}
              </li>
            }
          </ul>
        } @else {
          <p class="mt-1 text-sm">Asymptomatic</p>
        }
      </div>
      <div>
        <h3 class="text-sm font-semibold">Clinical signs</h3>
        @if (s().clinicalSigns.length) {
          <ul class="mt-2 flex flex-wrap gap-1.5">
            @for (t of s().clinicalSigns; track t) {
              <li class="rounded-full bg-muted px-2.5 py-1 text-xs">{{ t }}</li>
            }
          </ul>
        } @else {
          <p class="mt-1 text-sm text-muted-foreground">{{ nothing }}</p>
        }
      </div>
      <div>
        <h3 class="text-sm font-semibold">Key population / risk factors</h3>
        @if (s().riskFactors.length) {
          <ul class="mt-2 flex flex-wrap gap-1.5">
            @for (t of s().riskFactors; track t) {
              <li
                class="rounded-full bg-(--warning-subtle) px-2.5 py-1 text-xs text-(--warning-emphasis)"
              >
                {{ t }}
              </li>
            }
          </ul>
        } @else {
          <p class="mt-1 text-sm text-muted-foreground">{{ nothing }}</p>
        }
      </div>
    </div>

    <div class="mt-5">
      <h3 class="text-sm font-semibold">Field notes</h3>
      @if (s().fieldNotes.length) {
        <ul class="mt-2 grid gap-2">
          @for (n of s().fieldNotes; track n.text) {
            <li class="rounded-md border bg-muted/50 p-3 text-sm">
              <p>{{ n.text }}</p>
              <p class="mt-1 text-xs text-muted-foreground">
                {{ n.author }} · {{ n.role }} · {{ n.date | date: 'dd MMM yyyy' }}
              </p>
            </li>
          }
        </ul>
      } @else {
        <p class="mt-1 text-sm text-muted-foreground">{{ nothing }}</p>
      }
    </div>
  `,
})
export class ClinicalSummaryComponent {
  readonly c = input.required<Case>();
  protected readonly s = computed(() => this.c().summary);
  protected readonly nothing = NOTHING;

  /** Thresholds (°F) are an assumption - the PRD only names the labels. Confirm with the clinical team. */
  protected readonly temperatureLabel = computed(() => {
    const t = this.s().temperatureF;
    if (t === undefined) return null;
    return t < 95 ? 'Hypothermia' : t > 99.5 ? 'Fever' : 'Normal';
  });

  protected v(value: number | undefined, unit = ''): string {
    return value === undefined ? '–' : unit ? `${value} ${unit}` : `${value}`;
  }
}

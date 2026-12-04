import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type ChipTone = 'danger' | 'success' | 'muted' | 'warning';

/** Icon + label + value used for TB Symptoms / CXR / NAAT result status on the beneficiary card. */
@Component({
  selector: 'app-status-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="inline-flex items-center justify-center gap-1.5 rounded-full px-2.5 py-1 text-xs leading-none font-medium"
      [class]="toneClass()"
      [attr.title]="label() + ': ' + value()"
    >
      <svg
        class="size-3.5 shrink-0"
        [class]="iconShift()"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        @switch (tone()) {
          @case ('danger') {
            <path
              fill-rule="evenodd"
              d="M8.49 2.6a1.75 1.75 0 013.02 0l6.1 10.9A1.75 1.75 0 0116.1 16H3.9a1.75 1.75 0 01-1.52-2.5l6.11-10.9zM10 7a.75.75 0 00-.75.75v3a.75.75 0 001.5 0v-3A.75.75 0 0010 7zm0 7a1 1 0 100-2 1 1 0 000 2z"
              clip-rule="evenodd"
            />
          }
          @case ('success') {
            <path
              fill-rule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.7-9.3a.75.75 0 00-1.1-1l-3.2 3.5-1.4-1.4a.75.75 0 10-1.1 1l2 2a.75.75 0 001.1 0l3.7-4.1z"
              clip-rule="evenodd"
            />
          }
          @default {
            <path
              fill-rule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM6.75 9.25a.75.75 0 000 1.5h6.5a.75.75 0 000-1.5h-6.5z"
              clip-rule="evenodd"
            />
          }
        }
      </svg>
      <!-- One element for label + value so they share a baseline and centre together with the icon. -->
      <span class="translate-y-[0.5px]"
        ><span class="opacity-80">{{ label() }}:</span> {{ value() }}</span
      >
    </span>
  `,
})
export class StatusChipComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly tone = input<ChipTone>('muted');
  /**
   * Optical centring: caps sit a touch above the line-box middle, and the warning triangle's ink is
   * higher in its viewBox than the circle icons', so each gets a sub-pixel nudge to share one centre.
   */
  protected readonly iconShift = computed(() =>
    this.tone() === 'danger' ? 'translate-y-px' : 'translate-y-[0.5px]',
  );
  protected readonly toneClass = computed(
    () =>
      ({
        danger: 'bg-destructive/10 text-destructive',
        success: 'bg-success/10 text-success',
        warning: 'bg-(--warning-subtle) text-(--warning-emphasis)',
        muted: 'bg-muted text-muted-foreground',
      })[this.tone()],
  );
}

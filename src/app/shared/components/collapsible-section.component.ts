import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/** PRD: Clinical Summary, Diagnostics and Assessment Form are collapsible sections. */
@Component({
  selector: 'app-collapsible-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="rounded-lg border bg-card">
      <h2>
        <button
          type="button"
          class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
          [attr.aria-expanded]="open()"
          (click)="open.set(!open())"
        >
          <span class="text-base font-semibold">{{ title() }}</span>
          <span class="flex items-center gap-3 text-xs text-muted-foreground">
            <ng-content select="[slot=meta]" />
            <svg
              class="size-4 transition-transform"
              [class.rotate-180]="open()"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fill-rule="evenodd"
                d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                clip-rule="evenodd"
              />
            </svg>
          </span>
        </button>
      </h2>
      @if (open() || keepAlive()) {
        <div class="border-t px-5 py-4" [hidden]="!open()"><ng-content /></div>
      }
    </section>
  `,
})
export class CollapsibleSectionComponent {
  readonly title = input.required<string>();
  readonly open = model(false);
  /** Keep content mounted (hidden) while collapsed - for forms, so typed input isn't lost. */
  readonly keepAlive = input(false);
}

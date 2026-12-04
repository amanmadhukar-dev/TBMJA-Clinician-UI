import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ZardLoaderComponent } from 'Common-UI/v2/ui/loader';
import { SpinnerService } from '../../core/services/spinner.service';

@Component({
  selector: 'app-spinner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ZardLoaderComponent],
  template: `
    @if (spinner.loading()) {
      <div
        class="fixed inset-0 z-[1000] grid place-items-center bg-white/50"
        role="status"
        aria-label="Loading"
      >
        <z-loader zSize="lg" />
      </div>
    }
  `,
})
export class SpinnerComponent {
  readonly spinner = inject(SpinnerService);
}

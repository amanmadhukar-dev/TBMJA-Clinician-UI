import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ZardToastComponent } from 'Common-UI/v2/ui/toast';
import { SpinnerComponent } from './shared/components/spinner.component';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, SpinnerComponent, ZardToastComponent],
  template: `
    <app-spinner />
    <z-toaster position="bottom-right" [richColors]="true" />
    <router-outlet />
  `,
})
export class AppComponent {}

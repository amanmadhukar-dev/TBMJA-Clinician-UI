import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { ZardButtonComponent } from 'Common-UI/v2/ui/button';
import { ErrorStateService } from '../../core/error/error-state.service';

/**
 * Angular has no React-style error boundary, so this is the equivalent: wrap any
 * subtree in <app-error-boundary>; if GlobalErrorHandler records a fatal error
 * the projected content is replaced with a recoverable fallback. Navigating away
 * (or "Try again") clears it.
 */
@Component({
  selector: 'app-error-boundary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ZardButtonComponent],
  template: `
    @if (state.fatalError(); as err) {
      <div
        role="alert"
        class="mx-auto mt-16 max-w-md rounded-lg border bg-card p-8 text-center shadow-sm"
      >
        <h2 class="text-lg font-semibold">Something went wrong</h2>
        <p class="mt-2 text-sm text-muted-foreground">{{ err.message }}</p>
        @if (err.detail) {
          <pre class="mt-3 max-h-32 overflow-auto rounded bg-muted p-2 text-left text-xs">{{
            err.detail
          }}</pre>
        }
        <div class="mt-6 flex justify-center gap-2">
          <button type="button" z-button zType="outline" (click)="state.clear()">Try again</button>
          <button type="button" z-button (click)="home()">Back to home</button>
        </div>
      </div>
    } @else {
      <ng-content />
    }
  `,
})
export class ErrorBoundaryComponent {
  readonly state = inject(ErrorStateService);
  private readonly router = inject(Router);

  constructor() {
    // Any navigation gives the next page a clean slate.
    this.router.events.pipe(takeUntilDestroyed()).subscribe((e) => {
      if (e instanceof NavigationStart) this.state.clear();
    });
  }

  home(): void {
    this.state.clear();
    this.router.navigate(['/home']);
  }
}

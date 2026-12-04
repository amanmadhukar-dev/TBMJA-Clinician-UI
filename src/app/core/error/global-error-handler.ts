import { ErrorHandler, Injectable, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ErrorStateService } from './error-state.service';

/**
 * Replaces Angular's default ErrorHandler (MMU-UI's version just logs and rethrows).
 * Here uncaught errors are logged, then surfaced to the ErrorBoundary.
 * HTTP errors are already handled by the error interceptor, so they are only logged.
 *
 * Hook point: send `error` to Sentry/ELK/etc. inside `report()`.
 */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly state = inject(ErrorStateService);

  handleError(error: unknown): void {
    this.report(error);
    if (error instanceof HttpErrorResponse) return;
    // Chunk-load failures after a deploy are the one error a reload actually fixes.
    const message = this.messageOf(error);
    this.state.fatal({
      message: 'Something went wrong while displaying this page.',
      detail: environment.production ? undefined : message,
    });
  }

  private report(error: unknown): void {
    console.error('[GlobalErrorHandler]', error);
  }

  /** Errors are not always `Error` instances (Cornerstone rejects with plain objects). */
  private messageOf(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (typeof error === 'string') return error;
    try {
      return JSON.stringify(error);
    } catch {
      return String(error);
    }
  }
}

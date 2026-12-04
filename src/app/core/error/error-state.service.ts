import { Injectable, signal } from '@angular/core';
import { toast } from 'ngx-sonner';

export interface FatalError {
  message: string;
  detail?: string;
}

/**
 * Single place errors land:
 *  - `notify()`  -> non-blocking toast for small recoverable problems (API failures use ErrorDialogService instead)
 *  - `fatal()`   -> flips the ErrorBoundary into its fallback UI for unrecoverable render/runtime errors
 */
@Injectable({ providedIn: 'root' })
export class ErrorStateService {
  private readonly _fatal = signal<FatalError | null>(null);
  readonly fatalError = this._fatal.asReadonly();

  notify(message: string): void {
    toast.error(message);
  }

  fatal(error: FatalError): void {
    this._fatal.set(error);
  }

  clear(): void {
    this._fatal.set(null);
  }
}

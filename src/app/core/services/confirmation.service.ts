import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ZardDialogService } from 'Common-UI/v2/ui/dialog';

export type DialogVariant = 'info' | 'success' | 'warning' | 'error';

/**
 * confirm / alert modals - a thin, promise-free wrapper over Common-UI's ZardDialogService, so
 * dialogs look and behave like every other AMRIT app (MMU-UI's ConfirmationService does the same).
 */
@Injectable({ providedIn: 'root' })
export class ConfirmationService {
  private readonly dialog = inject(ZardDialogService);

  /** Yes/No question. Emits true when the user confirms, false on cancel. */
  confirm(
    title: string,
    message: string,
    options: { okText?: string; cancelText?: string; variant?: DialogVariant } = {},
  ): Observable<boolean> {
    return this.open(title, message, {
      okText: options.okText ?? 'Confirm',
      cancelText: options.cancelText ?? 'Cancel',
      variant: options.variant ?? 'info',
    });
  }

  /** Single-button notice. Variant controls the header accent (info / success / error). */
  alert(
    message: string,
    variant: DialogVariant = 'info',
    title?: string,
    okText = 'OK',
  ): Observable<boolean> {
    return this.open(title ?? variant.charAt(0).toUpperCase() + variant.slice(1), message, {
      okText,
      cancelText: null,
      variant,
    });
  }

  closeAll(): void {
    this.dialog.closeAll();
  }

  private open(
    title: string,
    message: string,
    o: { okText: string; cancelText: string | null; variant: DialogVariant },
  ): Observable<boolean> {
    const ref = this.dialog.create<unknown, unknown>({
      zTitle: title,
      zDescription: message,
      zContent: '',
      zOkText: o.okText,
      zCancelText: o.cancelText,
      zOkDestructive: o.variant === 'error',
      zStatus: o.variant === 'warning' ? undefined : o.variant,
      zWidth: '420px',
      // Not dismissible by backdrop / X: a confirmation must be answered explicitly.
      zClosable: false,
      zMaskClosable: false,
      // The dialog only accepts object results from the OK callback.
      zOnOk: () => ({ confirmed: true }),
      zOnCancel: () => undefined,
    });
    ref.disableClose = true;
    return new Observable<boolean>((sub) => {
      const s = ref.afterClosed().subscribe((r) => {
        sub.next((r as { confirmed?: boolean } | undefined)?.confirmed === true);
        sub.complete();
      });
      return () => s.unsubscribe();
    });
  }
}

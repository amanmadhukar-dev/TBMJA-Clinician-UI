import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { Observable, of } from 'rxjs';
import { ConfirmationService } from '../services/confirmation.service';

/** Implemented by pages that can hold unsaved input. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/** Equivalent of MMU-UI's CanDeactivateGuardService, with a confirmation modal. */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (
  component,
): Observable<boolean> => {
  if (!component.hasUnsavedChanges()) return of(true);
  return inject(ConfirmationService).confirm(
    'Discard changes?',
    'You have unsaved changes in the assessment form. If you leave now they will be lost.',
    { okText: 'Discard', cancelText: 'Keep editing', variant: 'warning' },
  );
};

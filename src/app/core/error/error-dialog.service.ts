import { Injectable, inject } from '@angular/core';
import { ConfirmationService } from '../services/confirmation.service';

/**
 * Error popups for failed API calls. One dialog at a time: further, different messages wait in line
 * (a page that fires several requests which all fail shows each reason once, in turn), and a message
 * that is already showing or waiting is not repeated.
 */
@Injectable({ providedIn: 'root' })
export class ErrorDialogService {
  private readonly confirmation = inject(ConfirmationService);
  private readonly queue: { title: string; message: string }[] = [];
  private showing: string | null = null;

  show(message: string, title = 'Something went wrong'): void {
    if (message === this.showing || this.queue.some((q) => q.message === message)) return;
    this.queue.push({ title, message });
    this.next();
  }

  private next(): void {
    if (this.showing !== null) return;
    const item = this.queue.shift();
    if (!item) return;
    this.showing = item.message;
    this.confirmation.alert(item.message, 'error', item.title).subscribe({
      complete: () => {
        this.showing = null;
        this.next();
      },
    });
  }
}

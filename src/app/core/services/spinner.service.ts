import { Injectable, computed, signal } from '@angular/core';

/** Global loading indicator driven by in-flight request count (see loading interceptor). */
@Injectable({ providedIn: 'root' })
export class SpinnerService {
  private readonly pending = signal(0);
  readonly loading = computed(() => this.pending() > 0);

  show(): void {
    this.pending.update((n) => n + 1);
  }

  hide(): void {
    this.pending.update((n) => Math.max(0, n - 1));
  }

  reset(): void {
    this.pending.set(0);
  }
}

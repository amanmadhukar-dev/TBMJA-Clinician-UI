import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { ZardInputDirective } from 'Common-UI/v2/ui/input';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

/**
 * Multi-line text field with:
 *  - Knowledge-base auto-complete suggestions (PRD: CDSS knowledge base) when `suggestions` is given
 *  - character counter / limit feedback
 */
@Component({
  selector: 'app-assisted-textarea',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ZardInputDirective],
  template: `
    <div class="relative">
      <textarea
        z-input
        class="w-full"
        [id]="inputId()"
        [rows]="rows()"
        [formControl]="control()"
        [maxLength]="maxLength() ?? 100000"
        [placeholder]="placeholder()"
        [attr.aria-invalid]="control().touched && control().invalid"
        (input)="onInput($event)"
      ></textarea>
    </div>
    @if (matches().length) {
      <ul class="mt-1 flex flex-wrap gap-1.5" aria-label="Suggestions">
        @for (m of matches(); track m) {
          <li>
            <button
              type="button"
              class="rounded-full border bg-accent px-2.5 py-1 text-xs hover:bg-primary/10"
              (click)="accept(m)"
            >
              {{ m }}
            </button>
          </li>
        }
      </ul>
    }
    @if (maxLength()) {
      <p class="mt-1 text-right text-xs text-muted-foreground">
        {{ control().value.length }}/{{ maxLength() }}
      </p>
    }
  `,
})
export class AssistedTextareaComponent {
  readonly control = input.required<FormControl<string>>();
  readonly inputId = input.required<string>();
  readonly rows = input(4);
  readonly maxLength = input<number | null>(null);
  readonly placeholder = input('');
  /** Knowledge-base terms; omit to disable auto-complete. */
  readonly suggestions = input<string[]>([]);

  private readonly typed = signal('');

  /** Suggestions for the phrase currently being typed (text after the last line break / full stop / comma). */
  protected readonly matches = computed(() => {
    const q =
      this.typed()
        .split(/[\n.,;]/)
        .pop()
        ?.trim()
        .toLowerCase() ?? '';
    if (q.length < 2) return [];
    return this.suggestions()
      .filter((t) => t.toLowerCase().includes(q) && t.toLowerCase() !== q)
      .slice(0, 6);
  });

  protected onInput(e: Event): void {
    this.typed.set((e.target as HTMLTextAreaElement).value);
  }

  protected accept(term: string): void {
    const value = this.control().value ?? '';
    const cut = Math.max(
      value.lastIndexOf('\n'),
      value.lastIndexOf('.'),
      value.lastIndexOf(','),
      value.lastIndexOf(';'),
    );
    const head = cut >= 0 ? value.slice(0, cut + 1) + ' ' : '';
    this.setValue(head + term);
  }

  private setValue(v: string): void {
    const max = this.maxLength();
    const value = max ? v.slice(0, max) : v;
    this.control().setValue(value);
    this.control().markAsDirty();
    this.typed.set(value);
  }
}

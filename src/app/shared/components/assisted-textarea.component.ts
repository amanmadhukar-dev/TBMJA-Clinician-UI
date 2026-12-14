import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { ZardInputDirective } from 'Common-UI/v2/ui/input';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { SpeechButton } from 'ngx-speech-button';

/** Only one mic may listen at a time. */
let activeMic: SpeechButton | null = null;

/**
 * Multi-line text field with:
 *  - Knowledge-base auto-complete suggestions (PRD: CDSS knowledge base) when `suggestions` is given
 *  - character counter / limit feedback
 */
@Component({
  selector: 'app-assisted-textarea',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ZardInputDirective, SpeechButton],
  template: `
    <div class="relative">
      <textarea
        z-input
        class="w-full pr-10"
        [id]="inputId()"
        [rows]="rows()"
        [formControl]="control()"
        [maxLength]="maxLength() ?? 100000"
        [placeholder]="placeholder()"
        [attr.aria-invalid]="control().touched && control().invalid"
        (input)="onInput($event)"
      ></textarea>
      <button
        type="button"
        ngxSpeechButton
        #speech="ngxSpeechButton"
        class="absolute right-2 top-2 rounded-full p-1"
        [class]="speech.listening() ? 'animate-pulse text-destructive' : 'text-muted-foreground'"
        [hidden]="!speech.available()"
        [config]="{ lang: 'en-IN', continuous: false, interimResults: true }"
        [attr.aria-label]="'Voice input for ' + (label() || inputId())"
        [attr.aria-pressed]="speech.listening() ? 'true' : 'false'"
        (click)="onMic(speech)"
        (transcriptChanged)="interim.set($event)"
        (transcriptCompleted)="onTranscript($event)"
        (error)="onError($event)"
      >
        <svg
          class="size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="9" y="2" width="6" height="12" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v4" />
        </svg>
      </button>
    </div>
    @if (speech.listening() && interim()) {
      <p class="mt-1 text-xs italic text-muted-foreground">{{ interim() }}</p>
    }
    @if (micError()) {
      <p class="mt-1 text-xs text-destructive" role="alert">{{ micError() }}</p>
    }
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
  /** Field name for the mic button's aria-label. */
  readonly label = input('');
  /** Knowledge-base terms; omit to disable auto-complete. */
  readonly suggestions = input<string[]>([]);

  private readonly typed = signal('');
  protected readonly interim = signal('');
  protected readonly micError = signal('');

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

  protected onMic(speech: SpeechButton): void {
    this.micError.set('');
    // `recognition` is typed protected in the package typings but is public at runtime.
    if (activeMic && activeMic !== speech)
      (activeMic as unknown as { recognition: SpeechRecognition | null }).recognition?.stop();
    activeMic = speech;
  }

  protected onTranscript(text: string): void {
    this.interim.set('');
    const current = (this.control().value ?? '').trimEnd();
    this.setValue(current ? `${current} ${text.trim()}` : text.trim());
  }

  protected onError(e: SpeechRecognitionErrorEvent): void {
    this.interim.set('');
    this.micError.set(
      e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? 'Microphone access is blocked. Allow it in your browser settings.'
        : e.error === 'no-speech'
          ? "Didn't catch that, try again."
          : 'Voice input failed, please type instead.',
    );
  }

  protected onInput(e: Event): void {
    this.micError.set('');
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

import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ZardButtonComponent } from 'Common-UI/v2/ui/button';
import { ZardInputDirective } from 'Common-UI/v2/ui/input';
import { ErrorStateService } from '../../../core/error/error-state.service';
import { ImageAnnotation, MAX_ANNOTATION_COMMENT_LENGTH } from '../../../core/models/case.model';
import {
  CornerstoneEngine,
  ImageBlockedError,
  ViewerAnnotationEvent,
  ViewerHandle,
  ViewerShape,
} from './cornerstone-engine.service';
import { DEFAULT_PRIMARY_TOOL, enabledTools } from './viewer-tools';

const POPOVER_W = 300;
const POPOVER_H = 220;

const TOOL_LABEL: Record<string, string> = {
  RectangleROI: 'Box',
  EllipticalROI: 'Oval',
  ArrowAnnotate: 'Arrow',
};

interface Meta {
  comment: string;
  author: string;
  updatedAt: string;
}

interface Popover {
  uid: string;
  /** new: just drawn (Cancel discards the mark) · edit: existing, editable · view: read-only */
  mode: 'new' | 'edit' | 'view';
  text: string;
}

const pointsOf = (s: ViewerShape): number[] =>
  ((s.data as { handles?: { points?: number[][] } }).handles?.points ?? [])
    .flat()
    .map((n) => Math.round(n * 100) / 100);

/**
 * Reusable DICOM viewport + toolbar. Give it a DICOM URL and it renders it.
 * With `canAnnotate`, the doctor can mark regions (box / oval / arrow), comment on each,
 * and save them; saved marks come back in through `annotations` and are redrawn.
 */
@Component({
  imports: [ZardButtonComponent, ZardInputDirective, FormsModule, DatePipe],
  selector: 'app-dicom-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dicom-viewer.component.html',
})
export class DicomViewerComponent {
  readonly dicomUrl = input.required<string>();
  /** `dicom` for a DICOM file, `image` for a PNG / JPEG. */
  readonly kind = input<'dicom' | 'image'>('dicom');
  /** Saved marks + comments to draw on load. */
  readonly annotations = input<ImageAnnotation[]>([]);
  readonly canAnnotate = input(false);
  /** Name stamped on new comments. */
  readonly author = input('');
  /**
   * The marks (with their comments) after every change. The viewer never saves anything itself: the
   * page keeps the list and stores it together with the assessment (Save draft / Submit).
   */
  readonly annotationsChange = output<ImageAnnotation[]>();
  /** The image could not be loaded and the doctor pressed Retry: the page should fetch a fresh link. */
  readonly retryRequested = output<void>();

  protected readonly maxLength = MAX_ANNOTATION_COMMENT_LENGTH;
  protected readonly toolLabel = TOOL_LABEL;
  protected readonly tools = computed(() =>
    enabledTools().filter((t) => t.kind !== 'annotation' || this.canAnnotate()),
  );
  /** Toolbar groups, each with a caption: how to look at the image, mark areas, measure. */
  protected readonly toolGroups = computed(() => {
    const shown = this.tools().filter((t) => t.button !== false);
    return [
      { label: 'View', tools: shown.filter((t) => t.kind === 'navigation') },
      { label: 'Annotations', tools: shown.filter((t) => t.kind === 'annotation') },
      { label: 'Measure', tools: shown.filter((t) => t.kind === 'measurement') },
    ].filter((g) => g.tools.length);
  });
  protected readonly activeTool = signal(DEFAULT_PRIMARY_TOOL);
  protected readonly inverted = signal(false);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  /** The image shows but its host blocks reading it (CORS): view-only fallback, no marks. */
  protected readonly blocked = signal(false);
  protected readonly fullscreen = signal(false);
  protected readonly panelOpen = signal(false);
  protected readonly popover = signal<Popover | null>(null);

  private readonly shapes = signal<ViewerShape[]>([]);
  private readonly meta = signal<Record<string, Meta>>({});
  /** uids in creation order - gives each mark a stable number. */
  private readonly order = signal<string[]>([]);
  private readonly renderTick = signal(0);
  private readonly areaSize = signal({ w: 0, h: 0 });
  /** Marks as the page last knew them (what came in, or what this viewer last reported). */
  private lastReported = '[]';
  private readonly restoredMarks = signal(false);

  private readonly shell = viewChild.required<ElementRef<HTMLDivElement>>('shell');
  private readonly area = viewChild.required<ElementRef<HTMLDivElement>>('area');
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('viewport');
  private readonly engine = inject(CornerstoneEngine);
  private readonly errors = inject(ErrorStateService);
  private handle: ViewerHandle | null = null;
  private offRender: (() => void) | null = null;
  private offShapes: (() => void) | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private restored = false;
  private generation = 0;

  /** Marks that have a comment (a freshly drawn one only counts once its comment is saved). */
  protected readonly items = computed(() => {
    this.renderTick();
    const shapes = this.shapes();
    const meta = this.meta();
    return this.order()
      .map((uid, i) => {
        const shape = shapes.find((s) => s.annotationUID === uid);
        if (!shape) return null;
        const anchor = this.status() === 'ready' ? this.handle?.shapeAnchor(uid) : null;
        return {
          uid,
          n: i + 1,
          shape,
          kind: TOOL_LABEL[shape.metadata.toolName] ?? 'Mark',
          meta: meta[uid] ?? null,
          pos: anchor ? { x: anchor[0], y: anchor[1] } : null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  });
  protected readonly savedItems = computed(() => this.items().filter((i) => i.meta));

  protected readonly popoverItem = computed(() => {
    const p = this.popover();
    return p ? (this.items().find((i) => i.uid === p.uid) ?? null) : null;
  });
  protected readonly popoverStyle = computed(() => {
    const pos = this.popoverItem()?.pos;
    if (!pos) return null;
    const { w, h } = this.areaSize();
    return {
      left: `${Math.max(8, Math.min(pos.x, w - POPOVER_W - 8))}px`,
      top: `${Math.max(8, Math.min(pos.y + 30, h - POPOVER_H - 8))}px`,
      width: `${POPOVER_W}px`,
    };
  });

  constructor() {
    effect(() => {
      const url = this.dicomUrl();
      const kind = this.kind();
      const el = this.host().nativeElement;
      untracked(() => void this.load(el, url, kind));
    });

    // Draw the saved marks once the image is up (not again after a save - they're already there).
    effect(() => {
      const ready = this.status() === 'ready';
      const saved = this.annotations() ?? [];
      untracked(() => {
        this.lastReported = this.fingerprint(saved);
        if (ready && !this.restored) this.restore(saved);
      });
    });

    // Switching the case between editable and read-only does not reload the image.
    effect(() => {
      const editable = this.canAnnotate();
      untracked(() => this.handle?.setEditable(editable));
    });

    // Report every change of the marks to the page (not the initial restore of what it handed in).
    effect(() => {
      const list = this.savedItems().map((i) => this.toAnnotation(i));
      if (!this.restoredMarks()) return;
      untracked(() => {
        if (!this.canAnnotate()) return; // view-only: never report changes
        const fp = this.fingerprint(list);
        if (fp === this.lastReported) return;
        this.lastReported = fp;
        this.annotationsChange.emit(list);
      });
    });

    inject(DestroyRef).onDestroy(() => {
      this.generation++;
      this.detach();
      this.handle?.destroy();
    });
  }

  /** Keeps state in sync when the user leaves full screen with Esc / browser UI. */
  @HostListener('document:fullscreenchange')
  protected onFullscreenChange(): void {
    this.fullscreen.set(document.fullscreenElement === this.shell().nativeElement);
  }

  protected toggleFullscreen(): void {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      // Whole shell (toolbar + image) goes full screen so tools stay usable.
      this.shell()
        .nativeElement.requestFullscreen()
        .catch(() => this.errors.notify('Full screen is not available in this browser.'));
    }
  }

  protected select(id: string): void {
    this.activeTool.set(id);
    this.handle?.setPrimaryTool(id);
    this.closePopover();
  }

  protected invert(): void {
    if (this.handle) this.inverted.set(this.handle.toggleInvert());
  }

  protected reset(): void {
    this.handle?.reset();
    this.inverted.set(false);
  }

  protected retry(): void {
    // The download link may have expired: the page fetches a fresh one, which rebuilds this viewer.
    this.retryRequested.emit();
  }

  // ---- marks & comments ----------------------------------------------------------------

  private onShapeEvent(e: ViewerAnnotationEvent): void {
    this.refreshShapes();
    if (e.type === 'completed') {
      this.discardUncommented(e.uid);
      if (!this.order().includes(e.uid)) this.order.update((o) => [...o, e.uid]);
      this.syncAreaSize();
      this.panelOpen.set(true);
      this.popover.set({ uid: e.uid, mode: 'new', text: '' });
    } else if (e.type === 'removed') {
      this.order.update((o) => o.filter((u) => u !== e.uid));
      this.meta.update(({ [e.uid]: _gone, ...rest }) => rest);
      if (this.popover()?.uid === e.uid) this.popover.set(null);
    }
  }

  private refreshShapes(): void {
    if (this.handle) this.shapes.set(this.handle.getShapes());
  }

  private restore(saved: ImageAnnotation[]): void {
    if (!this.handle) return;
    this.restored = true;
    this.handle.setShapes(saved.map((a) => a.shape as unknown as ViewerShape));
    this.meta.set(
      Object.fromEntries(
        saved.map((a) => [
          a.id,
          { comment: a.comment, author: a.author, updatedAt: a.updatedAt } satisfies Meta,
        ]),
      ),
    );
    this.order.set(saved.map((a) => a.id));
    this.refreshShapes();
    this.restoredMarks.set(true);
  }

  protected open(uid: string): void {
    const item = this.items().find((i) => i.uid === uid);
    if (!item) return;
    this.syncAreaSize();
    this.handle?.selectShape(uid);
    this.popover.set({
      uid,
      mode: this.canAnnotate() ? 'edit' : 'view',
      text: item.meta?.comment ?? '',
    });
  }

  protected setText(text: string): void {
    this.popover.update((p) => (p ? { ...p, text } : p));
  }

  protected saveComment(): void {
    const p = this.popover();
    const text = p?.text.trim();
    if (!p || !text || p.mode === 'view') return;
    const prev = this.meta()[p.uid];
    this.meta.update((m) => ({
      ...m,
      [p.uid]: {
        comment: text,
        author: prev?.author ?? this.author(),
        updatedAt: new Date().toISOString(),
      },
    }));
    this.handle?.labelShape(p.uid, text.length > 40 ? text.slice(0, 40) + '…' : text);
    this.refreshShapes(); // pick up the label so it is what gets saved
    this.closePopover();
  }

  /** Cancel on a fresh mark discards it; on an existing mark it just closes. */
  protected cancelComment(): void {
    const p = this.popover();
    if (p?.mode === 'new') this.handle?.removeShape(p.uid);
    this.closePopover();
  }

  protected deleteMark(): void {
    const p = this.popover();
    if (p) this.handle?.removeShape(p.uid);
    this.closePopover();
  }

  /** A mark is only kept with a comment: drop any drawn mark that never got one. */
  private discardUncommented(except?: string): void {
    const meta = this.meta();
    for (const uid of this.order()) {
      if (uid !== except && !meta[uid]) this.handle?.removeShape(uid);
    }
  }

  protected closePopover(): void {
    this.discardUncommented();
    this.popover.set(null);
    this.handle?.selectShape(null);
  }

  private toAnnotation(i: { uid: string; shape: ViewerShape; meta: Meta | null }): ImageAnnotation {
    return {
      id: i.uid,
      tool: i.shape.metadata.toolName,
      comment: i.meta?.comment ?? '',
      author: i.meta?.author ?? '',
      updatedAt: i.meta?.updatedAt ?? '',
      shape: i.shape as unknown as Record<string, unknown>,
    };
  }

  /** Order-independent summary used to tell whether anything changed since the last save. */
  private fingerprint(list: ImageAnnotation[]): string {
    return JSON.stringify(
      [...(list ?? [])]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((a) => [a.id, a.comment, pointsOf(a.shape as unknown as ViewerShape)]),
    );
  }

  private syncAreaSize(): void {
    const el = this.area().nativeElement;
    this.areaSize.set({ w: el.clientWidth, h: el.clientHeight });
  }

  // ---- loading -------------------------------------------------------------------------

  private detach(): void {
    this.offRender?.();
    this.offShapes?.();
    this.offRender = this.offShapes = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  private async load(el: HTMLDivElement, url: string, kind: 'dicom' | 'image'): Promise<void> {
    const gen = ++this.generation;
    this.detach();
    this.handle?.destroy();
    this.handle = null;
    this.restored = false;
    this.restoredMarks.set(false);
    this.shapes.set([]);
    this.popover.set(null);
    this.status.set('loading');
    this.blocked.set(false);
    try {
      const handle = await this.engine.mount(el, url, kind, this.canAnnotate());
      if (gen !== this.generation) return handle.destroy(); // superseded / destroyed while loading
      this.handle = handle;
      handle.setEditable(this.canAnnotate()); // it may have changed while the image loaded
      this.offRender = handle.onRender(() => this.renderTick.update((n) => n + 1));
      // Window resize / full screen change the viewport size; re-sync so marks stay on the image.
      this.resizeObserver = new ResizeObserver(() => {
        this.handle?.resize();
        this.renderTick.update((n) => n + 1);
      });
      this.resizeObserver.observe(el);
      this.offShapes = handle.onShapeEvent((e) => this.onShapeEvent(e));
      this.activeTool.set(DEFAULT_PRIMARY_TOOL);
      this.inverted.set(false);
      this.status.set('ready');
    } catch (err) {
      if (gen !== this.generation) return;
      console.error('[DicomViewer] failed to load image', err);
      this.status.set('error');
      if (err instanceof ImageBlockedError) this.blocked.set(true);
      else this.errors.notify('Could not load the X-ray image.');
    }
  }
}

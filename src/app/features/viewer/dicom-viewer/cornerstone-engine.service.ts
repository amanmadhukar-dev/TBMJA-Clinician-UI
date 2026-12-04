import { Injectable, inject } from '@angular/core';
import {
  Enums as CoreEnums,
  RenderingEngine,
  cache,
  eventTarget,
  getWebWorkerManager,
  imageLoader,
  init as coreInit,
  metaData,
  type Types,
} from '@cornerstonejs/core';
import { internal as loaderInternal, wadors, wadouri } from '@cornerstonejs/dicom-image-loader';
import { AuthService } from '../../../core/services/auth.service';
import {
  Enums as ToolEnums,
  ToolGroupManager,
  addTool,
  annotation as csAnnotation,
  init as toolsInit,
  type Types as ToolTypes,
} from '@cornerstonejs/tools';
import { DEFAULT_PRIMARY_TOOL, ViewerToolDef, enabledTools } from './viewer-tools';

let nextId = 0;

/** True for a signed storage link (AWS S3 `X-Amz-Signature=` / Azure `sig=`): no extra auth header may be added. */
export function isPresignedUrl(url: string | undefined): boolean {
  return /[?&](x-amz-signature|x-amz-credential|sig)=/i.test(url ?? '');
}

/** Zoom limits of the scroll wheel, relative to the fitted image (1 = whole image visible). */
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 30;

/** Local (PNG / JPEG) images by id; the viewport asks the metadata provider about them like any image. */
const localImages = new Map<string, { gray: boolean; rows: number; columns: number }>();
/** Mounts currently holding each image id, so a stale mount never evicts an image a newer one uses. */
const imageRefs = new Map<string, number>();

/**
 * A plain image has no DICOM header, but the stack viewport insists on a modality (and a pixel module
 * that says RGB for a colour image). Without this it cannot build the image and shows nothing.
 */
function localImageMetadata(type: string, imageId: string): unknown {
  const info = localImages.get(imageId);
  if (!info) return undefined;
  if (type === 'generalSeriesModule') return { modality: 'OT' };
  if (type === 'imagePixelModule') {
    return {
      samplesPerPixel: info.gray ? 1 : 3,
      photometricInterpretation: info.gray ? 'MONOCHROME2' : 'RGB',
      rows: info.rows,
      columns: info.columns,
      bitsAllocated: 8,
      bitsStored: 8,
      highBit: 7,
      pixelRepresentation: 0,
    };
  }
  return undefined;
}

/**
 * Some archives contain files whose embedded window (WindowCenter/Width) doesn't
 * overlap the real pixel values, which renders as a solid white/black image.
 * Returns a robust auto window (1st-99th percentile) only in that case, else null
 * so the file's own window is respected.
 */
function fallbackVoiRange(image: Types.IImage): { lower: number; upper: number } | null {
  const first = (v: number | number[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const wc = first(image.windowCenter);
  const ww = first(image.windowWidth);
  const { minPixelValue: min, maxPixelValue: max } = image;
  if (wc === undefined || ww === undefined || ww <= 0 || max <= min) return null;
  const lower = wc - ww / 2;
  const upper = wc + ww / 2;
  const overlap = Math.min(upper, max) - Math.max(lower, min);
  if (overlap > 0.05 * (max - min)) return null; // window is sensible for this data

  const data = image.getPixelData();
  const bins = 4096;
  const hist = new Uint32Array(bins);
  const scale = (bins - 1) / (max - min);
  for (const v of data) hist[Math.floor((v - min) * scale)]++;
  const at = (q: number) => {
    let acc = 0;
    const target = q * data.length;
    for (let b = 0; b < bins; b++) {
      acc += hist[b];
      if (acc >= target) return min + b / scale;
    }
    return max;
  };
  const lo = at(0.01);
  const hi = at(0.99);
  return hi > lo ? { lower: lo, upper: hi } : { lower: min, upper: max };
}

/** Cornerstone/dicom-parser reject with `{ error: string }`-like objects, not Errors. */
function describeLoadError(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  const msg =
    (e as { error?: unknown; message?: unknown } | null)?.error ??
    (e as { message?: unknown } | null)?.message;
  return typeof msg === 'string' ? msg : 'Unknown DICOM load error';
}

/**
 * The image loads in the browser but its host does not allow this site to read the pixels (missing
 * CORS headers, e.g. on the storage bucket), so it can be shown but not marked up.
 */
export class ImageBlockedError extends Error {
  constructor() {
    super('The image host does not allow this site to read it (CORS).');
  }
}

/** A drawn mark, as the viewer library stores it (round-tripped verbatim for persistence). */
export type ViewerShape = ToolTypes.Annotation;

export type ViewerAnnotationEvent =
  | { type: 'completed'; uid: string }
  | { type: 'modified'; uid: string }
  | { type: 'removed'; uid: string };

/** Text drawn next to an arrow until its comment is saved (the library drops arrows with no text). */
export const ARROW_PLACEHOLDER_TEXT = '•';

/** Handle returned for one mounted viewport. Everything the UI can do to it goes through here. */
export interface ViewerHandle {
  /** Switches marking on / off: off shows the marks view-only (no moving, resizing or drawing). */
  setEditable(editable: boolean): void;
  setPrimaryTool(toolId: string): void;
  toggleInvert(): boolean;
  reset(): void;
  /** Every mark currently drawn on this viewport (deep copies). */
  getShapes(): ViewerShape[];
  /** Replaces all marks with `shapes` (e.g. the saved ones). */
  setShapes(shapes: ViewerShape[]): void;
  removeShape(uid: string): void;
  /** Gives the mark a text label on the image (arrows only; other shapes are labelled by the UI). */
  labelShape(uid: string, text: string): void;
  selectShape(uid: string | null): void;
  /** Canvas position (CSS px in the viewport) of a mark's top-left corner, for badges. */
  shapeAnchor(uid: string): [number, number] | null;
  /** Fires when marks are drawn, edited or removed. Returns unsubscribe. */
  onShapeEvent(cb: (e: ViewerAnnotationEvent) => void): () => void;
  /** Call after the viewport element changed size (window resize, full screen): re-syncs the image with the marks. */
  resize(): void;
  /** Fires after every render (camera, window/level, resize) so overlays can re-anchor. Returns unsubscribe. */
  onRender(cb: () => void): () => void;
  destroy(): void;
}

/**
 * The only file that talks to Cornerstone3D directly (besides the tool registry).
 * The component and the rest of the app depend on `ViewerHandle`, so swapping or
 * upgrading the rendering library, or adding annotation persistence, stays local.
 */
@Injectable({ providedIn: 'root' })
export class CornerstoneEngine {
  private readonly auth = inject(AuthService);
  private ready: Promise<void> | null = null;

  /** One-time global init (core, tools, DICOM loader + web worker). Safe to call repeatedly. */
  init(): Promise<void> {
    this.ready ??= (async () => {
      await coreInit();
      metaData.addProvider(localImageMetadata, 10_000);
      this.initDicomLoader();
      toolsInit();
      for (const t of enabledTools()) this.register(t);
    })();
    return this.ready;
  }

  /**
   * Equivalent of the loader's own `init()`, minus its worker (see decode.worker.ts).
   * `beforeSend` is the seam for authenticated image fetches (PACS proxy / backend).
   */
  private initDicomLoader(): void {
    loaderInternal.setOptions({
      beforeSend: (xhr: XMLHttpRequest, imageId?: string) => {
        // A pre-signed link (S3) already carries its authorisation in the query string; adding our
        // own Authorization header makes S3 reject the request ("only one auth mechanism allowed").
        if (isPresignedUrl(imageId)) return;
        const token = this.auth.token;
        if (token) xhr.setRequestHeader('Authorization', token);
      },
    });
    wadors.register();
    wadouri.register();
    getWebWorkerManager().registerWorker(
      'dicomImageLoader',
      () => new Worker(new URL('./decode.worker', import.meta.url), { type: 'module' }),
      { maxWorkerInstances: 1 },
    );
  }

  /**
   * Decodes a PNG / JPEG into a local Cornerstone image (grayscale when every pixel is gray, so window /
   * invert behave like on a DICOM; RGB otherwise). Pixel spacing is 1, so marks live in image pixels -
   * the same `shape` structure as on a DICOM. The browser must be allowed to read the file (CORS).
   */
  private async cacheWebImage(url: string): Promise<string> {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    await img.decode().catch(async () => {
      // Does it load at all without the CORS check? Then the host is blocking us, not the file broken.
      const plain = new Image();
      plain.src = url;
      const shows = await plain.decode().then(
        () => true,
        () => false,
      );
      throw shows ? new ImageBlockedError() : new Error('The image could not be loaded.');
    });
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    const pixels = width * height;
    let gray = true;
    for (let i = 0; i < pixels && gray; i++) {
      gray = rgba[i * 4] === rgba[i * 4 + 1] && rgba[i * 4 + 1] === rgba[i * 4 + 2];
    }
    const scalarData = new Uint8Array(gray ? pixels : pixels * 3);
    for (let i = 0; i < pixels; i++) {
      if (gray) scalarData[i] = rgba[i * 4];
      else {
        scalarData[i * 3] = rgba[i * 4];
        scalarData[i * 3 + 1] = rgba[i * 4 + 1];
        scalarData[i * 3 + 2] = rgba[i * 4 + 2];
      }
    }
    const imageId = `local:web-image-${++nextId}`;
    localImages.set(imageId, { gray, rows: height, columns: width });
    const image = imageLoader.createAndCacheLocalImage(imageId, {
      scalarData,
      dimensions: [width, height],
      spacing: [1, 1],
      origin: [0, 0, 0],
      frameOfReferenceUID: `web-image-frame-${nextId}`,
    });
    // The helper leaves the window at 0 / 0 (which renders black) and counts an RGB pixel as one component.
    image.windowCenter = (image.minPixelValue + image.maxPixelValue) / 2;
    image.windowWidth = Math.max(1, image.maxPixelValue - image.minPixelValue);
    if (!gray) image.numberOfComponents = 3;
    return imageId;
  }

  /**
   * Renders `url` into `element`: a DICOM file (any WADO-URI reachable one) or, with `kind: 'image'`,
   * a PNG / JPEG.
   */
  async mount(
    element: HTMLDivElement,
    url: string,
    kind: 'dicom' | 'image' = 'dicom',
    canAnnotate = true,
  ): Promise<ViewerHandle> {
    await this.init();

    const id = ++nextId;
    const engineId = `engine-${id}`;
    const viewportId = `viewport-${id}`;
    const toolGroupId = `toolgroup-${id}`;

    const engine = new RenderingEngine(engineId);
    engine.enableElement({
      viewportId,
      element,
      type: CoreEnums.ViewportType.STACK,
      defaultOptions: { background: [0, 0, 0] as Types.Point3 },
    });
    const viewport = engine.getViewport(viewportId) as Types.IStackViewport;

    const tools = enabledTools();
    const group = ToolGroupManager.createToolGroup(toolGroupId)!;
    for (const t of tools) group.addTool(t.tool.toolName);
    group.addViewport(viewportId, engineId);

    const { MouseBindings } = ToolEnums;
    // Right button = zoom, middle = pan, always available whatever the left-click tool is.
    const zoom = tools.find((t) => t.id === 'zoom');
    const pan = tools.find((t) => t.id === 'pan');
    // Zoom also answers a two-finger pinch (which pans along with it); the wheel is handled below.
    const secondary: {
      name: string;
      bindings: { mouseButton?: number; numTouchPoints?: number }[];
    }[] = [];
    if (zoom)
      secondary.push({
        name: zoom.tool.toolName,
        bindings: [{ mouseButton: MouseBindings.Secondary }, { numTouchPoints: 2 }],
      });
    if (pan)
      secondary.push({
        name: pan.tool.toolName,
        bindings: [{ mouseButton: MouseBindings.Auxiliary }],
      });

    // Read-only: the marks are drawn but the annotation tools are only "enabled", which renders
    // them without answering input (a passive tool would still let the user move / resize a mark).
    let editable = canAnnotate;
    let current: ViewerToolDef | undefined;
    const activate = (def: ViewerToolDef) => {
      if (!editable && def.kind === 'annotation') return;
      current = def;
      // Passivate everything that isn't a fixed secondary binding, then bind the chosen tool to left-click.
      for (const t of tools) {
        if (secondary.some((s) => s.name === t.tool.toolName)) continue;
        if (!editable && t.kind === 'annotation') group.setToolEnabled(t.tool.toolName);
        else group.setToolPassive(t.tool.toolName);
      }
      // A tool bound to several buttons needs all of them in one call.
      const own = secondary.filter((s) => s.name === def.tool.toolName).flatMap((s) => s.bindings);
      group.setToolActive(def.tool.toolName, {
        bindings: [{ mouseButton: MouseBindings.Primary }, ...own],
      });
      for (const s of secondary) {
        if (s.name !== def.tool.toolName) group.setToolActive(s.name, { bindings: s.bindings });
      }
    };
    // Boxes / ovals carry the doctor's comment (shown by the app), not pixel statistics: the image
    // has no calibrated pixel spacing, so the library's "Area: n mm²" text would be misleading.
    const hideStats: Record<string, { textBoxVisibility: boolean }> = {};
    for (const t of tools) {
      if (t.kind === 'annotation' && t.id !== 'arrow')
        hideStats[t.tool.toolName] = { textBoxVisibility: false };
    }
    csAnnotation.config.style.setToolGroupToolStyles(toolGroupId, hideStats);
    // Comments are entered through the app's own UI, not the library's window.prompt().
    const arrow = tools.find((t) => t.id === 'arrow');
    if (arrow) {
      group.setToolConfiguration(arrow.tool.toolName, {
        getTextCallback: (done: (text: string) => void) => done(ARROW_PLACEHOLDER_TEXT),
        changeTextCallback: (data: { text?: string }, _e: unknown, done: (text: string) => void) =>
          done(data.text ?? ARROW_PLACEHOLDER_TEXT),
      });
    }
    activate(tools.find((t) => t.id === DEFAULT_PRIMARY_TOOL)!);

    let initialVoi: { lower: number; upper: number } | null = null;
    const applyInitialVoi = () => {
      if (initialVoi) viewport.setProperties({ voiRange: initialVoi });
    };

    let imageId: string | undefined;
    try {
      // Load first: Cornerstone reports bad files as plain-object rejections that
      // otherwise escape setStack() and reach the global handler (blank page).
      imageId = kind === 'image' ? await this.cacheWebImage(url) : `wadouri:${url}`;
      imageRefs.set(imageId, (imageRefs.get(imageId) ?? 0) + 1);
      if (kind === 'dicom') {
        // The library also rejects its own cached promise; unhandled, that reaches the app's global
        // error page. The failure is reported below, so swallow this second copy.
        cache.getImageLoadObject(imageId)?.promise.catch(() => undefined);
        await imageLoader.loadAndCacheImage(imageId).catch((e: unknown) => {
          throw new Error(describeLoadError(e));
        });
      }
      await viewport.setStack([imageId]);
      const image = cache.getImage(imageId);
      if (image && kind === 'image') {
        // A plain image has no window of its own: show its full range.
        if (!image.color) initialVoi = { lower: image.minPixelValue, upper: image.maxPixelValue };
      } else if (image) {
        initialVoi = fallbackVoiRange(image);
      }
      applyInitialVoi();
      viewport.render();
    } catch (err) {
      this.teardown(engine, toolGroupId, imageId);
      throw err;
    }

    // Scroll wheel = zoom towards the pointer (the library's zoom tool has no wheel binding).
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = element.getBoundingClientRect();
      const at: Types.Point2 = [e.clientX - rect.left, e.clientY - rect.top];
      const lines = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
      const factor = Math.exp(-e.deltaY * lines * 0.0015);
      const before = viewport.canvasToWorld(at);
      viewport.setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, viewport.getZoom() * factor)));
      const after = viewport.canvasToWorld(at);
      const cam = viewport.getCamera();
      // Keep the point under the pointer where it was.
      const shift = [before[0] - after[0], before[1] - after[1], before[2] - after[2]];
      viewport.setCamera({
        position: cam.position!.map((v, i) => v + shift[i]) as Types.Point3,
        focalPoint: cam.focalPoint!.map((v, i) => v + shift[i]) as Types.Point3,
      });
      viewport.render();
    };
    element.addEventListener('wheel', onWheel, { passive: false });

    return {
      setEditable: (value) => {
        editable = value;
        const def = current && (value || current.kind !== 'annotation') ? current : undefined;
        activate(def ?? tools.find((t) => t.id === DEFAULT_PRIMARY_TOOL)!);
        viewport.render();
      },
      setPrimaryTool: (toolId) => {
        const def = tools.find((t) => t.id === toolId);
        if (def) activate(def);
      },
      toggleInvert: () => {
        const next = !viewport.getProperties().invert;
        viewport.setProperties({ invert: next });
        viewport.render();
        return next;
      },
      reset: () => {
        viewport.resetProperties();
        applyInitialVoi();
        viewport.resetCamera();
        viewport.render();
      },
      resize: () => {
        engine.resize(true, true); // immediate, keep the current zoom / pan
        viewport.render();
      },
      ...this.shapeApi(element, viewport, tools),
      onRender: (cb) => {
        element.addEventListener(CoreEnums.Events.IMAGE_RENDERED, cb);
        return () => element.removeEventListener(CoreEnums.Events.IMAGE_RENDERED, cb);
      },
      destroy: () => {
        element.removeEventListener('wheel', onWheel);
        this.clearShapes(element, tools);
        this.teardown(engine, toolGroupId, imageId);
      },
    };
  }

  private shapeTools(tools: ViewerToolDef[]): string[] {
    return tools.filter((t) => t.kind === 'annotation').map((t) => t.tool.toolName);
  }

  private shapesOf(element: HTMLDivElement, tools: ViewerToolDef[]): ViewerShape[] {
    return this.shapeTools(tools).flatMap((name) => [
      ...((csAnnotation.state.getAnnotations(name, element) as ViewerShape[] | undefined) ?? []),
    ]);
  }

  private clearShapes(element: HTMLDivElement, tools: ViewerToolDef[]): void {
    for (const s of this.shapesOf(element, tools))
      csAnnotation.state.removeAnnotation(s.annotationUID!);
  }

  /** Mark (annotation) operations for one viewport. Keeps every Cornerstone annotation call in this file. */
  private shapeApi(
    element: HTMLDivElement,
    viewport: Types.IStackViewport,
    tools: ViewerToolDef[],
  ): Pick<
    ViewerHandle,
    | 'getShapes'
    | 'setShapes'
    | 'removeShape'
    | 'labelShape'
    | 'selectShape'
    | 'shapeAnchor'
    | 'onShapeEvent'
  > {
    const arrowName = tools.find((t) => t.id === 'arrow')?.tool.toolName;
    const find = (uid: string) =>
      this.shapesOf(element, tools).find((s) => s.annotationUID === uid);
    const E = ToolEnums.Events;
    const markTools = new Set(this.shapeTools(tools));
    return {
      getShapes: () => this.shapesOf(element, tools).map((s) => JSON.parse(JSON.stringify(s))),
      setShapes: (shapes) => {
        this.clearShapes(element, tools);
        for (const raw of shapes) {
          const shape = JSON.parse(JSON.stringify(raw)) as ViewerShape;
          // The frame-of-reference / image id are per-load; re-point the shape at this viewport's image.
          shape.metadata = {
            ...shape.metadata,
            FrameOfReferenceUID: viewport.getFrameOfReferenceUID(),
            referencedImageId: viewport.getCurrentImageId(),
          };
          shape.highlighted = false;
          shape.invalidated = true;
          csAnnotation.state.addAnnotation(shape, element);
        }
        viewport.render();
      },
      removeShape: (uid) => {
        csAnnotation.state.removeAnnotation(uid);
        viewport.render();
      },
      labelShape: (uid, text) => {
        const s = find(uid);
        if (!s || s.metadata.toolName !== arrowName) return;
        (s.data as { text?: string }).text = text || ARROW_PLACEHOLDER_TEXT;
        viewport.render();
      },
      selectShape: (uid) => {
        csAnnotation.selection.deselectAnnotation();
        if (uid) csAnnotation.selection.setAnnotationSelected(uid, true);
        viewport.render();
      },
      shapeAnchor: (uid) => {
        const pts = (find(uid)?.data as { handles?: { points?: Types.Point3[] } } | undefined)
          ?.handles?.points;
        if (!pts?.length) return null;
        const canvas = pts.map((p) => viewport.worldToCanvas(p));
        return [Math.min(...canvas.map((c) => c[0])), Math.min(...canvas.map((c) => c[1]))];
      },
      onShapeEvent: (cb) => {
        const mine = (e: Event): ViewerShape | undefined => {
          const a = (e as CustomEvent<{ annotation?: ViewerShape }>).detail?.annotation;
          // Only our own marks: measurement tools (length / angle) fire the same events.
          return a &&
            markTools.has(a.metadata.toolName) &&
            a.metadata.FrameOfReferenceUID === viewport.getFrameOfReferenceUID()
            ? a
            : undefined;
        };
        const on = (type: ViewerAnnotationEvent['type']) => (e: Event) => {
          const a = mine(e);
          if (a?.annotationUID) cb({ type, uid: a.annotationUID });
        };
        const pairs: [string, (e: Event) => void][] = [
          [E.ANNOTATION_COMPLETED, on('completed')],
          [E.ANNOTATION_MODIFIED, on('modified')],
          [E.ANNOTATION_REMOVED, on('removed')],
        ];
        for (const [name, fn] of pairs) eventTarget.addEventListener(name, fn);
        return () => {
          for (const [name, fn] of pairs) eventTarget.removeEventListener(name, fn);
        };
      },
    };
  }

  private register(t: ViewerToolDef): void {
    // addTool throws if a tool was already registered (e.g. HMR) - ignore that.
    try {
      addTool(t.tool as never);
    } catch {
      /* already registered */
    }
  }

  /** Frees this mount's viewport and, once no other mount uses it, its image (never the whole cache). */
  private teardown(engine: RenderingEngine, toolGroupId: string, imageId?: string): void {
    ToolGroupManager.destroyToolGroup(toolGroupId);
    engine.destroy();
    if (!imageId) return;
    const left = (imageRefs.get(imageId) ?? 1) - 1;
    if (left > 0) {
      imageRefs.set(imageId, left);
      return;
    }
    imageRefs.delete(imageId);
    localImages.delete(imageId);
    cache.removeImageLoadObject(imageId, { force: true });
  }
}

import { ApiDocumentLink, DocumentFormat, ImageAnnotation } from '../../core/models/case.model';

/**
 * The file format of a document, from its content type (file extension as a fallback).
 * Anything else (a PDF report ...) has no image to mark up and returns null.
 */
export function documentFormat(
  link: Pick<ApiDocumentLink, 'contentType' | 'fileName'>,
): DocumentFormat | null {
  const type = (link.contentType ?? '').toLowerCase();
  const name = (link.fileName ?? '').toLowerCase();
  if (type.includes('dicom') || /\.(dcm|dicom)$/.test(name)) return 'DICOM';
  if (type === 'image/png' || name.endsWith('.png')) return 'PNG';
  if (type === 'image/jpeg' || type === 'image/jpg' || /\.jpe?g$/.test(name)) return 'JPEG';
  return null;
}

/**
 * Shape fields the viewer rewrites on every load or redraw (the engine's `setShapes` re-points the
 * image / frame ids and resets the flags; stats are recomputed). They are not edits by the doctor,
 * so they must not make an untouched image look changed.
 */
const VOLATILE_SHAPE_KEYS = new Set([
  'highlighted',
  'invalidated',
  'cachedStats',
  'referencedImageId',
  'FrameOfReferenceUID',
]);

/** JSON with object keys sorted and view-state keys dropped, so equal content gives an equal string. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([k, v]) => !VOLATILE_SHAPE_KEYS.has(k) && v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/**
 * Order-independent summary of a document's marks: equal strings mean nothing changed. It covers
 * what a save persists per mark (`id`, `tool`, `comment`, the whole `shape`) compared exactly, so
 * any coordinate, tool or shape-data change counts as an edit.
 */
export function annotationsFingerprint(list: ImageAnnotation[]): string {
  return canonical(
    [...(list ?? [])]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((a) => [a.id, a.tool, a.comment, a.shape]),
  );
}

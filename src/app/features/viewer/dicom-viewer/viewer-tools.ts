import {
  AngleTool,
  ArrowAnnotateTool,
  EllipticalROITool,
  LengthTool,
  PanTool,
  RectangleROITool,
  WindowLevelTool,
  ZoomTool,
} from '@cornerstonejs/tools';
import { environment } from '../../../../environments/environment';

/**
 * Viewer tool registry - the single place to add/remove viewer capabilities.
 *
 * `kind: 'navigation'` tools ship today. `kind: 'annotation'` tools are fully
 * wired but hidden behind `environment.viewer.annotations`; flipping that flag
 * (per environment, or later per user role) makes them appear in the toolbar
 * with no other code change. To add a new tool, import its class from
 * @cornerstonejs/tools and append an entry below.
 */
export interface ViewerToolDef {
  /** Stable id used by the toolbar and (later) saved layouts. */
  id: string;
  label: string;
  kind: 'navigation' | 'annotation' | 'measurement';
  /** Cornerstone tool class; `toolName` is read from the class itself. */
  tool: { toolName: string };
  /** What the tool does, shown as the button's tooltip. */
  hint: string;
  /** false: the tool works (wheel / pinch / right-drag) but has no toolbar button. */
  button?: boolean;
}

export const VIEWER_TOOLS: readonly ViewerToolDef[] = [
  {
    id: 'windowLevel',
    label: 'Brightness',
    kind: 'navigation',
    tool: WindowLevelTool,
    hint: 'Drag on the image to change its brightness and contrast',
  },
  {
    id: 'pan',
    label: 'Move image',
    kind: 'navigation',
    tool: PanTool,
    hint: 'Drag the image to move it around (middle mouse button also works)',
  },
  // Zoom has no button: scroll wheel, pinch (touch) or right-drag. See the engine's bindings.
  {
    id: 'zoom',
    label: 'Zoom',
    kind: 'navigation',
    tool: ZoomTool,
    hint: 'Scroll or pinch to zoom',
    button: false,
  },
  // ---- marks with comments (feature-flagged: environment.viewer.annotations) ----
  {
    id: 'box',
    label: 'Box',
    kind: 'annotation',
    tool: RectangleROITool,
    hint: 'Draw a box around an area, then add a comment',
  },
  {
    id: 'oval',
    label: 'Oval',
    kind: 'annotation',
    tool: EllipticalROITool,
    hint: 'Draw an oval around an area, then add a comment',
  },
  {
    id: 'arrow',
    label: 'Arrow',
    kind: 'annotation',
    tool: ArrowAnnotateTool,
    hint: 'Point an arrow at an area, then add a comment',
  },
  // ---- measurements (feature-flagged: environment.viewer.measurements) ----
  {
    id: 'length',
    label: 'Measure',
    kind: 'measurement',
    tool: LengthTool,
    hint: 'Click and drag to measure a distance',
  },
  {
    id: 'angle',
    label: 'Angle',
    kind: 'measurement',
    tool: AngleTool,
    hint: 'Click three points to measure an angle',
  },
];

export const DEFAULT_PRIMARY_TOOL = 'windowLevel';

/** Tools the current environment/user is allowed to see. */
export function enabledTools(): ViewerToolDef[] {
  return VIEWER_TOOLS.filter(
    (t) =>
      t.kind === 'navigation' ||
      (t.kind === 'annotation' && environment.viewer.annotations) ||
      (t.kind === 'measurement' && environment.viewer.measurements),
  );
}

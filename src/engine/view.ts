import type { Bounds } from './geometry.ts';
import type { CameraView } from './camera.ts';

// What an exported frame can show, so drawings far outside it are skipped.
// resvg aborts the whole process when a see-through layer (a fading shape or fill)
// lies more than a canvas away from the picture, e.g. off to the side of a camera zoom.
//
//   ┌ area ─────────────┐
//   │    ┌ canvas ┐     │   ○ skipped
//   │    └────────┘  ○ drawn
//   └───────────────────┘

// 2D affine matrix [a b c d e f]: x' = a x + c y + e, y' = b x + d y + f.
type Matrix = [number, number, number, number, number, number];

// `matrix` takes the drawing's own coordinates to the page's, where `area` is.
export interface View { matrix: Matrix; area: Bounds }

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

// Room around the canvas, in canvases, for strokes and text that outgrow their bounds.
// Must stay under 1, where resvg aborts.
const MARGIN = 0.5;
// Spare edge, in canvases, when cutting a fading group to the canvas.
const CUT_MARGIN = 0.05;

function multiply(m: Matrix, n: Matrix): Matrix {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}

function stepMatrix(name: string, [x, y]: number[]): Matrix {
  switch (name) {
    case 'translate': return [1, 0, 0, 1, x, y ?? 0];
    case 'scale': return [x, 0, 0, y ?? x, 0, 0];
    case 'rotate': {
      const angle = x * Math.PI / 180;
      return [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0];
    }
    default: throw new Error(`Unsupported transform: ${name}`);
  }
}

// The canvas around the middle of a camera shot, in page units, with a margin on every side.
// The page is fitted into the canvas, so the canvas is as big or bigger.
function canvasAround(shot: CameraView, [w, h]: [number, number], width: number, height: number, margin: number): Bounds {
  const scale = Math.min(width / w, height / h) * shot.zoom;
  const boxW = width / scale * (1 + margin * 2);
  const boxH = height / scale * (1 + margin * 2);
  return { x: shot.x - boxW / 2, y: shot.y - boxH / 2, w: boxW, h: boxH };
}

// What an exported frame of this shot can show, in the drawing's coordinates.
export function shotView(shot: CameraView, size: [number, number], width: number, height: number): View {
  return { matrix: IDENTITY, area: canvasAround(shot, size, width, height, MARGIN) };
}

// Where a fading group is cut.
export function shotCut(shot: CameraView, size: [number, number], width: number, height: number): Bounds {
  return canvasAround(shot, size, width, height, CUT_MARGIN);
}

// The view from inside a group with this transform, e.g. "translate(10 20) scale(2)".
export function viewInside(view: View, transform: string): View {
  const steps = [...transform.matchAll(/(\w+)\(([^)]*)\)/g)].map(([, name, args]) => stepMatrix(name, args.trim().split(/\s+/).map(Number)));
  return { ...view, matrix: steps.reduce(multiply, view.matrix) };
}

export function outOfView({ matrix: [a, b, c, d, e, f], area }: View, box: Bounds): boolean {
  const corners = [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]];
  const xs = corners.map(([x, y]) => a * x + c * y + e);
  const ys = corners.map(([x, y]) => b * x + d * y + f);
  return Math.max(...xs) < area.x || Math.min(...xs) > area.x + area.w
    || Math.max(...ys) < area.y || Math.min(...ys) > area.y + area.h;
}

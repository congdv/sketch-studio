import type { MorphShape, Point, SceneElement } from './types.ts';
import { figureBounds } from './figure.ts';

export interface Bounds { x: number; y: number; w: number; h: number }

// A morphing shape's target follows every move and resize of the shape.
function withMorph(e: SceneElement, change: (to: SceneElement) => SceneElement): SceneElement {
  const m = e.animation?.morph;
  if (!m) { return e; }
  return { ...e, animation: { ...e.animation!, morph: { ...m, to: change(m.to as SceneElement) as MorphShape } } } as SceneElement;
}

export function moveElement(e: SceneElement, dx: number, dy: number): SceneElement {
  return withMorph(moveShape(e, dx, dy), (to) => moveShape(to, dx, dy));
}

function moveShape(e: SceneElement, dx: number, dy: number): SceneElement {
  const shift = ([x, y]: Point): Point => [x + dx, y + dy];
  switch (e.type) {
    case 'rect':
    case 'group':
    case 'figure':
    case 'text': return { ...e, x: e.x + dx, y: e.y + dy };
    case 'ellipse': return { ...e, cx: e.cx + dx, cy: e.cy + dy };
    case 'line': return { ...e, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy };
    case 'arrow': return { ...e, from: shift(e.from), to: shift(e.to) };
    case 'polygon':
    case 'path': return { ...e, points: e.points.map(shift) };
  }
}

export function bounds(e: SceneElement): Bounds {
  switch (e.type) {
    case 'group': {
      const angle = e.rotation * Math.PI / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const [w, h] = e.size.map((value) => value * e.scale);
      const corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) =>
        [e.x + x * cos - y * sin, e.y + x * sin + y * cos]);
      const xs = corners.map(([x]) => x);
      const ys = corners.map(([, y]) => y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
    case 'figure': return figureBounds(e);
    case 'rect': return { x: e.x, y: e.y, w: e.w, h: e.h };
    case 'ellipse': return { x: e.cx - e.w / 2, y: e.cy - e.h / 2, w: e.w, h: e.h };
    case 'text': {
      const size = e.size ?? 32;
      return { x: e.x, y: e.y - size, w: Math.max(size, e.text.length * size * 0.6), h: size * 1.2 };
    }
    default: {
      const points = e.type === 'line' ? [[e.x1, e.y1], [e.x2, e.y2]]
        : e.type === 'arrow' ? [e.from, e.to] : e.points;
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
  }
}

const MIN_PATH_POINTS = 2;
const MIN_POLYGON_POINTS = 3;

// Editable points of line-like shapes; null for shapes edited by size or text.
export function shapePoints(e: SceneElement): Point[] | null {
  switch (e.type) {
    case 'line': return [[e.x1, e.y1], [e.x2, e.y2]];
    case 'arrow': return [e.from, e.to];
    case 'path':
    case 'polygon': return e.points;
    default: return null;
  }
}

export function movePoint(e: SceneElement, index: number, point: Point): SceneElement {
  switch (e.type) {
    case 'line': return index === 0 ? { ...e, x1: point[0], y1: point[1] } : { ...e, x2: point[0], y2: point[1] };
    case 'arrow': return index === 0 ? { ...e, from: point } : { ...e, to: point };
    case 'path':
    case 'polygon': return { ...e, points: e.points.map((p, i) => i === index ? point : p) };
    default: return e;
  }
}

// Insert after `segment`; a polygon's last segment closes back to its first point.
export function insertPoint(e: SceneElement, segment: number, point: Point): SceneElement {
  if (e.type !== 'path' && e.type !== 'polygon') { return e; }
  return { ...e, points: [...e.points.slice(0, segment + 1), point, ...e.points.slice(segment + 1)] };
}

export function removePoint(e: SceneElement, index: number): SceneElement {
  if (e.type !== 'path' && e.type !== 'polygon') { return e; }

  const min = e.type === 'path' ? MIN_PATH_POINTS : MIN_POLYGON_POINTS;
  if (e.points.length <= min) { return e; }
  return { ...e, points: e.points.filter((_, i) => i !== index) };
}

function distanceToSegment([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Closest edge of a path or polygon to `point`, for adding a point there.
export function nearestSegment(e: SceneElement, point: Point): { index: number; distance: number } | null {
  if (e.type !== 'path' && e.type !== 'polygon') { return null; }

  const count = e.type === 'polygon' ? e.points.length : e.points.length - 1;
  let best: { index: number; distance: number } | null = null;
  for (let i = 0; i < count; i++) {
    const distance = distanceToSegment(point, e.points[i], e.points[(i + 1) % e.points.length]);
    if (!best || distance < best.distance) { best = { index: i, distance }; }
  }
  return best;
}

// Resize by dragging a corner of the selection box; the opposite corner stays put.
export const Corner = { NW: 'nw', NE: 'ne', SW: 'sw', SE: 'se' } as const;
export type Corner = typeof Corner[keyof typeof Corner];

const MIN_SIDE = 4;

// Components and text scale evenly; stretching would distort them.
export function locksAspect(e: SceneElement): boolean {
  return e.type === 'group' || e.type === 'text' || e.type === 'figure';
}

// New box when `corner` is dragged to `point`, optionally keeping proportions.
export function dragBox(from: Bounds, corner: Corner, [px, py]: Point, keepRatio: boolean): Bounds {
  const west = corner === Corner.NW || corner === Corner.SW;
  const north = corner === Corner.NW || corner === Corner.NE;
  const fx = west ? from.x + from.w : from.x;
  const fy = north ? from.y + from.h : from.y;
  let w = Math.max(MIN_SIDE, west ? fx - px : px - fx);
  let h = Math.max(MIN_SIDE, north ? fy - py : py - fy);
  if (keepRatio && from.w > 0 && from.h > 0) {
    const s = Math.max(w / from.w, h / from.h);
    w = from.w * s;
    h = from.h * s;
  }
  return { x: west ? fx - w : fx, y: north ? fy - h : fy, w, h };
}

// Map an element from its box `from` into box `to`. Stroke widths stay the same.
export function resizeElement(e: SceneElement, from: Bounds, to: Bounds): SceneElement {
  return withMorph(resizeShape(e, from, to), (target) => resizeShape(target, from, to));
}

function resizeShape(e: SceneElement, from: Bounds, to: Bounds): SceneElement {
  const sx = from.w ? to.w / from.w : 1;
  const sy = from.h ? to.h / from.h : 1;
  const map = ([x, y]: Point): Point => [to.x + (x - from.x) * sx, to.y + (y - from.y) * sy];
  switch (e.type) {
    case 'rect': { const [x, y] = map([e.x, e.y]); return { ...e, x, y, w: e.w * sx, h: e.h * sy }; }
    case 'ellipse': { const [cx, cy] = map([e.cx, e.cy]); return { ...e, cx, cy, w: e.w * sx, h: e.h * sy }; }
    case 'line': { const [x1, y1] = map([e.x1, e.y1]); const [x2, y2] = map([e.x2, e.y2]); return { ...e, x1, y1, x2, y2 }; }
    case 'arrow': return { ...e, from: map(e.from), to: map(e.to) };
    case 'polygon':
    case 'path': return { ...e, points: e.points.map(map) };
    case 'figure': { const [x, y] = map([e.x, e.y]); return { ...e, x, y, height: e.height * sy }; }
    case 'text': {
      const s = sx;
      return { ...e, x: to.x + (e.x - from.x) * s, y: to.y + (e.y - from.y) * s, size: (e.size ?? 32) * s };
    }
    case 'group': {
      const s = sx;
      return { ...e, x: to.x + (e.x - from.x) * s, y: to.y + (e.y - from.y) * s, scale: e.scale * s };
    }
  }
}

// Box spanned by two drag points, in any direction.
export function boxBetween([x1, y1]: Point, [x2, y2]: Point): Bounds {
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
}

// Indexes of elements whose bounds touch the box (drag-to-select).
export function elementsInBox(elements: SceneElement[], box: Bounds): number[] {
  return elements.flatMap((e, i) => {
    if (e.hidden) { return []; }
    const b = bounds(e);
    const touches = b.x <= box.x + box.w && b.x + b.w >= box.x && b.y <= box.y + box.h && b.y + b.h >= box.y;
    return touches ? [i] : [];
  });
}

export interface StylePatch { stroke?: string; fill?: string; width?: number; color?: string; weight?: number }
const FILLED = new Set(['rect', 'ellipse', 'polygon']);

// Apply a style to picked elements: line colour/width to drawn shapes, fill to
// closed shapes, colour to text. Placed components are left as they are.
export function restyle(elements: SceneElement[], indexes: number[], patch: StylePatch): SceneElement[] {
  return elements.map((e, i) => {
    if (!indexes.includes(i) || e.type === 'group') { return e; }
    if (e.type === 'text') {
      return { ...e, ...(patch.color === undefined ? {} : { color: patch.color }), ...(patch.weight === undefined ? {} : { weight: patch.weight }) };
    }
    return {
      ...e,
      ...(patch.stroke === undefined ? {} : { stroke: patch.stroke }),
      ...(patch.width === undefined ? {} : { width: patch.width }),
      ...(patch.fill === undefined || !FILLED.has(e.type) ? {} : { fill: patch.fill }),
    };
  });
}

// Box around several elements.
export function unionBounds(elements: SceneElement[], indexes: number[]): Bounds {
  const boxes = indexes.map((i) => bounds(elements[i]));
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

// Scale picked elements together from box `from` to box `to`, keeping their layout.
// Callers keep proportions when the pick holds text or components.
export function resizeMany(elements: SceneElement[], indexes: number[], from: Bounds, to: Bounds): SceneElement[] {
  const sx = from.w ? to.w / from.w : 1;
  const sy = from.h ? to.h / from.h : 1;
  return elements.map((e, i) => {
    if (!indexes.includes(i)) { return e; }
    const b = bounds(e);
    const mapped = { x: to.x + (b.x - from.x) * sx, y: to.y + (b.y - from.y) * sy, w: b.w * sx, h: b.h * sy };
    return resizeElement(e, b, mapped);
  });
}

// Two-point shapes are reshaped by dragging their ends; resize corners would sit on top of them.
export function hasCorners(e: SceneElement): boolean {
  return e.type !== 'line' && e.type !== 'arrow';
}

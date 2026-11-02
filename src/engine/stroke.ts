import type { PathEl, Point } from './types.ts';

const SIMPLIFY_TOLERANCE = 1.5;
const MIN_STROKE_LENGTH = 6;
const STROKE_ROUGHNESS = 0.4;

export interface PenStyle { color: string; width: number }

function distanceToSegment([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) { return Math.hypot(px - ax, py - ay); }

  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Ramer-Douglas-Peucker: drop points that sit within `tolerance` of the line
// between their neighbours, so a hand stroke keeps its shape with few points.
export function simplifyStroke(points: Point[], tolerance = SIMPLIFY_TOLERANCE): Point[] {
  if (points.length < 3) { return points; }

  const first = points[0];
  const last = points[points.length - 1];
  let farthest = 0;
  let farthestIndex = 0;
  points.forEach((p, i) => {
    const d = distanceToSegment(p, first, last);
    if (d > farthest) { farthest = d; farthestIndex = i; }
  });
  if (farthest <= tolerance) { return [first, last]; }

  const left = simplifyStroke(points.slice(0, farthestIndex + 1), tolerance);
  const right = simplifyStroke(points.slice(farthestIndex), tolerance);
  return [...left.slice(0, -1), ...right];
}

function strokeLength(points: Point[]): number {
  return points.reduce((sum, p, i) => i === 0 ? 0 : sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]), 0);
}

// Null for a tap or tiny scribble, which would only add clutter.
export function strokeToPath(points: Point[], style: PenStyle): PathEl | null {
  if (strokeLength(points) < MIN_STROKE_LENGTH) { return null; }
  return { type: 'path', points: simplifyStroke(points), stroke: style.color, width: style.width, rough: STROKE_ROUGHNESS };
}

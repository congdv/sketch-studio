import type { MorphShape, Point, ShapeElement } from './types.ts';

// Outline points of a shape, resampled so any two outlines line up point for point.
// Closed outlines run clockwise from their top-left-most point.

const OUTLINE_POINTS = 72;
const ELLIPSE_SAMPLES = 96;
const MORPHABLE = new Set(['rect', 'ellipse', 'polygon', 'path', 'line']);

export interface Outline { points: Point[]; closed: boolean }

export function canMorph(e: { type: string }): e is MorphShape {
  return MORPHABLE.has(e.type);
}

function corners(e: MorphShape): Outline {
  switch (e.type) {
    case 'rect': return { closed: true, points: [[e.x, e.y], [e.x + e.w, e.y], [e.x + e.w, e.y + e.h], [e.x, e.y + e.h]] };
    case 'ellipse': return { closed: true, points: Array.from({ length: ELLIPSE_SAMPLES }, (_, i): Point => {
      const t = i / ELLIPSE_SAMPLES * Math.PI * 2;
      return [e.cx + Math.cos(t) * e.w / 2, e.cy + Math.sin(t) * e.h / 2];
    }) };
    case 'polygon': return { closed: true, points: e.points };
    case 'path': return { closed: false, points: e.points };
    case 'line': return { closed: false, points: [[e.x1, e.y1], [e.x2, e.y2]] };
  }
}

// Evenly spaced points along the polyline (closed: back to the start).
function resample(points: Point[], closed: boolean, count: number): Point[] {
  const route = closed ? [...points, points[0]] : points;
  const lengths = route.slice(1).map((p, i) => Math.hypot(p[0] - route[i][0], p[1] - route[i][1]));
  const total = lengths.reduce((a, b) => a + b, 0);
  if (!total) { return Array.from({ length: count }, () => [...points[0]] as Point); }

  const steps = closed ? count : count - 1;
  const out: Point[] = [];
  let segment = 0;
  let walked = 0;
  for (let i = 0; i < count; i++) {
    const want = total * i / steps;
    while (segment < lengths.length - 1 && walked + lengths[segment] < want) { walked += lengths[segment]; segment++; }
    const u = lengths[segment] ? (want - walked) / lengths[segment] : 0;
    const [a, b] = [route[segment], route[segment + 1]];
    out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
  }
  return out;
}

// Closed outlines: clockwise on screen, starting at the top-left-most point.
function normalise(points: Point[]): Point[] {
  const area = points.reduce((sum, [x, y], i) => { const [nx, ny] = points[(i + 1) % points.length]; return sum + x * ny - nx * y; }, 0);
  const clockwise = area < 0 ? [...points].reverse() : points;
  const first = clockwise.reduce((best, [x, y], i) => x + y < clockwise[best][0] + clockwise[best][1] ? i : best, 0);
  return [...clockwise.slice(first), ...clockwise.slice(0, first)];
}

export function outline(e: MorphShape | ShapeElement): Outline {
  if (!canMorph(e)) { throw new Error(`A ${e.type} has no outline to morph`); }
  const { points, closed } = corners(e);
  const even = resample(points, closed, OUTLINE_POINTS);
  return { closed, points: closed ? normalise(even) : even };
}

// Outline part way (u = 0..1) from shape a to shape b.
export function morphOutline(a: MorphShape | ShapeElement, b: MorphShape | ShapeElement, u: number): Outline {
  const from = outline(a);
  const to = outline(b);
  return {
    closed: u < 0.5 ? from.closed : to.closed,
    points: from.points.map(([x, y], i): Point => [x + (to.points[i][0] - x) * u, y + (to.points[i][1] - y) * u]),
  };
}

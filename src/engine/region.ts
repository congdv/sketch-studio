import type { Point, ShapeElement } from './types.ts';
import { NO_COLOR } from './palette.ts';

// Find the closed area around a click, like a paint bucket, as a polygon outline.
//
//   lines -> wall grid -> flood from the click -> grow back to the lines -> outer edge -> simplify
//
// Works on the ideal shapes (not the rough jitter), with walls a little thicker than
// the drawn lines so small gaps between strokes still close.

const CELL = 2;
// Extra wall thickness on each side of a line, in canvas units.
const TOLERANCE = 3;
const DEFAULT_WIDTH = 3;
// A freehand stroke whose ends are this close counts as a closed loop.
const CLOSE_GAP = 24;
const ELLIPSE_STEPS = 48;
const MAX_POINTS = 200;
const FIRST_TOLERANCE = 1;

type Grid = { w: number; h: number; cells: Uint8Array };

// Outline segments of a shape, as polylines; closed shapes repeat their first point.
function outlines(e: ShapeElement): Point[][] {
  switch (e.type) {
    case 'text': return [];
    case 'rect': return [[[e.x, e.y], [e.x + e.w, e.y], [e.x + e.w, e.y + e.h], [e.x, e.y + e.h], [e.x, e.y]]];
    case 'ellipse': return [Array.from({ length: ELLIPSE_STEPS + 1 }, (_, i) => {
      const a = i / ELLIPSE_STEPS * Math.PI * 2;
      return [e.cx + e.w / 2 * Math.cos(a), e.cy + e.h / 2 * Math.sin(a)] as Point;
    })];
    case 'polygon': return [[...e.points, e.points[0]]];
    case 'line': return [[[e.x1, e.y1], [e.x2, e.y2]]];
    case 'arrow': return [[e.from, e.to]];
    case 'path': {
      const first = e.points[0];
      const last = e.points[e.points.length - 1];
      const closes = Math.hypot(first[0] - last[0], first[1] - last[1]) <= CLOSE_GAP;
      return [closes ? [...e.points, first] : e.points];
    }
  }
}

// Mark every cell within `radius` of the polyline as wall.
function stamp(grid: Grid, line: Point[], radius: number) {
  const r = Math.ceil(radius / CELL);
  const mark = (x: number, y: number) => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) { continue; }
        const gx = cx + dx;
        const gy = cy + dy;
        if (gx < 0 || gy < 0 || gx >= grid.w || gy >= grid.h) { continue; }
        grid.cells[gy * grid.w + gx] = 1;
      }
    }
  };
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1];
    const [x1, y1] = line[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (CELL / 2)));
    for (let s = 0; s <= steps; s++) { mark(x0 + (x1 - x0) * s / steps, y0 + (y1 - y0) * s / steps); }
  }
}

// Cells reachable from the start without crossing a wall; null if it leaks to the canvas edge.
function flood(grid: Grid, start: number): Uint8Array | null {
  const inside = new Uint8Array(grid.cells.length);
  const queue = [start];
  inside[start] = 1;
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % grid.w;
    const y = (i - x) / grid.w;
    if (x === 0 || y === 0 || x === grid.w - 1 || y === grid.h - 1) { return null; }
    for (const n of [i - 1, i + 1, i - grid.w, i + grid.w]) {
      if (grid.cells[n] || inside[n]) { continue; }
      inside[n] = 1;
      queue.push(n);
    }
  }
  return inside;
}

// Grow the area into the walls so the fill reaches the middle of the lines.
function growInto(grid: Grid, inside: Uint8Array, steps: number) {
  for (let s = 0; s < steps; s++) {
    const next = inside.slice();
    for (let i = 0; i < inside.length; i++) {
      if (!inside[i]) { continue; }
      const x = i % grid.w;
      const ns = [x > 0 ? i - 1 : -1, x < grid.w - 1 ? i + 1 : -1, i - grid.w, i + grid.w];
      for (const n of ns) {
        if (n >= 0 && n < inside.length && grid.cells[n]) { next[n] = 1; }
      }
    }
    inside.set(next);
  }
}

// The longest closed loop of cell edges between inside and outside: the outer edge.
function outerEdge(grid: Grid, inside: Uint8Array): Point[] {
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < grid.w && y < grid.h && inside[y * grid.w + x] === 1;
  const key = (x: number, y: number) => y * (grid.w + 1) + x;
  const next = new Map<number, number[]>();
  const link = (ax: number, ay: number, bx: number, by: number) => {
    const k = key(ax, ay);
    const list = next.get(k);
    if (list) { list.push(key(bx, by)); } else { next.set(k, [key(bx, by)]); }
  };

  // Edges run clockwise around inside cells.
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      if (!at(x, y)) { continue; }
      if (!at(x, y - 1)) { link(x, y, x + 1, y); }
      if (!at(x + 1, y)) { link(x + 1, y, x + 1, y + 1); }
      if (!at(x, y + 1)) { link(x + 1, y + 1, x, y + 1); }
      if (!at(x - 1, y)) { link(x, y + 1, x, y); }
    }
  }

  let best: Point[] = [];
  let bestArea = 0;
  for (const startKey of next.keys()) {
    const loop: Point[] = [];
    let k = startKey;
    while (next.get(k)?.length) {
      loop.push([k % (grid.w + 1), Math.floor(k / (grid.w + 1))]);
      k = next.get(k)!.pop()!;
    }
    const area = Math.abs(loop.reduce((sum, [x, y], i) => {
      const [nx, ny] = loop[(i + 1) % loop.length];
      return sum + x * ny - nx * y;
    }, 0));
    if (area > bestArea) { best = loop; bestArea = area; }
  }
  return best.map(([x, y]) => [x * CELL, y * CELL]);
}

// Ramer-Douglas-Peucker on an open polyline.
function simplifyLine(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) { return points; }
  const [ax, ay] = points[0];
  const [bx, by] = points[points.length - 1];
  const len = Math.hypot(bx - ax, by - ay);
  let far = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    // Distance to the chord, or to its start when both ends meet.
    const d = len === 0 ? Math.hypot(px - ax, py - ay) : Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
    if (d > far) { far = d; index = i; }
  }
  if (far <= tolerance) { return [points[0], points[points.length - 1]]; }
  return [...simplifyLine(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplifyLine(points.slice(index), tolerance)];
}

// Simplify a closed ring, loosening until it fits the polygon point limit.
function simplifyRing(ring: Point[]): Point[] {
  let tolerance = FIRST_TOLERANCE;
  for (;;) {
    const half = Math.floor(ring.length / 2);
    const out = [...simplifyLine(ring.slice(0, half + 1), tolerance).slice(0, -1), ...simplifyLine([...ring.slice(half), ring[0]], tolerance).slice(0, -1)];
    if (out.length <= MAX_POINTS) { return out; }
    tolerance *= 2;
  }
}

export function regionAt(parts: ShapeElement[], [px, py]: Point, [width, height]: [number, number]): Point[] | null {
  const grid: Grid = { w: Math.ceil(width / CELL), h: Math.ceil(height / CELL), cells: new Uint8Array(0) };
  grid.cells = new Uint8Array(grid.w * grid.h);
  const cx = Math.floor(px / CELL);
  const cy = Math.floor(py / CELL);
  if (cx < 0 || cy < 0 || cx >= grid.w || cy >= grid.h) { return null; }

  // Only drawn outlines are walls; earlier fills have no outline.
  let thickest = 0;
  for (const part of parts) {
    if (part.type !== 'text' && part.stroke === NO_COLOR) { continue; }
    const radius = (part.type === 'text' ? 0 : part.width ?? DEFAULT_WIDTH) / 2 + TOLERANCE;
    thickest = Math.max(thickest, radius);
    for (const line of outlines(part)) { stamp(grid, line, radius); }
  }

  const start = cy * grid.w + cx;
  if (grid.cells[start]) { return null; }
  const inside = flood(grid, start);
  if (!inside) { return null; }

  growInto(grid, inside, Math.floor(thickest / CELL));
  const ring = simplifyRing(outerEdge(grid, inside));
  return ring.length >= 3 ? ring : null;
}

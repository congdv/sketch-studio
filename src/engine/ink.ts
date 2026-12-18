import { getStroke } from 'perfect-freehand';
import { svgPathProperties } from 'svg-path-properties';
import type { PenName, Point } from './types.ts';

// What a shape's outline is drawn with. Sketch is rough.js; Ink swells and
// tapers like a brush pen. Fills are always rough.js.
export const Pen = { Sketch: 'sketch', Ink: 'ink' } as const satisfies Record<string, PenName>;

export const PENS: { value: PenName; label: string }[] = [
  { value: Pen.Sketch, label: 'Sketch' },
  { value: Pen.Ink, label: 'Ink' },
];

export const isPen = (v: unknown): v is PenName => PENS.some((p) => p.value === v);

// rough.js options for the line: ink follows one stroke, not a doubled one.
export function penOptions(pen: PenName | undefined) {
  return pen === Pen.Ink ? { disableMultiStroke: true } : {};
}

const SAMPLE_STEP = 4;
const SAME_POINT = 0.01;
// rough.js leaves small gaps between the segments of one line.
const JOIN_GAP = 12;
// 75 degrees: above a tight curve plus rough.js wobble, below a square corner.
const CORNER_ANGLE = Math.PI * 75 / 180;

// Pressure rises and falls along the stroke, around the middle value.
const BASE_PRESSURE = 0.5;
const PRESSURE_SWING = 0.35;
const PRESSURE_WAVE = 160;
const GOLDEN_ANGLE = 2.4;

const THINNING = 0.7;
const SMOOTHING = 0.6;
const STREAMLINE = 0.35;
// Taper length: a few line widths, never more than a share of a short stroke.
const TAPER_WIDTHS = 4;
const TAPER_SHARE = 0.3;

interface Run { points: Point[]; length: number }

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const lengthOf = (points: Point[]) => points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0);
// Overall direction, ignoring the wobble along the way.
const heading = (points: Point[]) => {
  const [a, b] = [points[0], points[points.length - 1]];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
};

// Evenly spaced points of each "M ..." run of a path.
function sampleRuns(d: string): Point[][] {
  return (d.match(/M[^M]*/g) ?? []).map((part) => {
    const path = new svgPathProperties(part);
    const total = path.getTotalLength();
    const steps = Math.max(1, Math.ceil(total / SAMPLE_STEP));
    return Array.from({ length: steps + 1 }, (_, i): Point => {
      const p = path.getPointAtLength(total * i / steps);
      return [p.x, p.y];
    });
  });
}

// The pen stays down when the next segment starts here and heads the same way.
function continues(before: Point[], next: Point[]): boolean {
  if (distance(before[before.length - 1], next[0]) > JOIN_GAP) { return false; }

  const turn = heading(next) - heading(before);
  return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < CORNER_ANGLE;
}

// rough.js writes a line segment by segment. Join them into pen strokes,
// lifting only at sharp corners:  ___ ___  ->  ______      ___|  ->  ___ + |
function penRuns(d: string): Run[] {
  const runs: Point[][] = [];
  let before: Point[] | null = null;
  for (const segment of sampleRuns(d)) {
    if (before && continues(before, segment)) { runs[runs.length - 1].push(...segment.slice(1)); }
    else { runs.push([...segment]); }
    before = segment;
  }
  return runs.map((points) => ({ points, length: lengthOf(points) })).filter((r) => r.length > SAME_POINT);
}

// The first `length` units of a run, ending exactly there.
function cut(points: Point[], length: number): Point[] {
  const out: Point[] = [points[0]];
  let left = length;
  for (let i = 1; i < points.length; i++) {
    const step = distance(points[i - 1], points[i]);
    if (step >= left) {
      const u = step ? left / step : 0;
      const [a, b] = [points[i - 1], points[i]];
      return [...out, [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]];
    }
    out.push(points[i]);
    left -= step;
  }
  return out;
}

// Pressure depends on distance and seed only, so a growing stroke keeps its shape.
function withPressure(points: Point[], phase: number): [number, number, number][] {
  let walked = 0;
  return points.map(([x, y], i) => {
    walked += i ? distance(points[i - 1], points[i]) : 0;
    return [x, y, BASE_PRESSURE + PRESSURE_SWING * Math.sin(phase + walked / PRESSURE_WAVE * Math.PI * 2)];
  });
}

const fixed = (n: number) => n.toFixed(2);

// Smooth closed path through the midpoints of the outline.
function outlinePath(outline: number[][]): string {
  if (outline.length < 3) { return ''; }
  const curves = outline.map(([x, y], i) => {
    const [nx, ny] = outline[(i + 1) % outline.length];
    return `${fixed(x)} ${fixed(y)} ${fixed((x + nx) / 2)} ${fixed((y + ny) / 2)}`;
  });
  return `M ${fixed(outline[0][0])} ${fixed(outline[0][1])} Q ${curves.join(' ')} Z`;
}

function strokePath(points: Point[], length: number, width: number, phase: number): string {
  const taper = Math.min(width * TAPER_WIDTHS, length * TAPER_SHARE);
  return outlinePath(getStroke(withPressure(points, phase), {
    size: width, thinning: THINNING, smoothing: SMOOTHING, streamline: STREAMLINE,
    simulatePressure: false, start: { taper }, end: { taper }, last: true,
  }));
}

// Ink version of a line path: returns the filled outline drawn so far
// (progress 0..1), one pen stroke after another.
export function inkStroke(d: string, width: number, seed: number): (progress: number) => string {
  const runs = penRuns(d);
  const total = runs.reduce((sum, r) => sum + r.length, 0);
  const draw = (progress: number) => {
    let left = total * progress;
    return runs.flatMap((run, i) => {
      const length = Math.min(run.length, left);
      left -= length;
      if (length <= SAME_POINT) { return []; }
      const points = length < run.length ? cut(run.points, length) : run.points;
      return [strokePath(points, length, width, (seed + i) * GOLDEN_ANGLE)];
    }).join(' ').trim();
  };

  // Finished strokes are asked for on every later frame.
  let done: string | undefined;
  return (progress) => progress >= 1 ? done ??= draw(1) : draw(progress);
}

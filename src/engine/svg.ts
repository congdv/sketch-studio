import { svgPathProperties } from 'svg-path-properties';
import type { Point, ShapeElement } from './types.ts';

// Turn an SVG drawing (pasted from any model or tool) into sketch parts.
// Handles rect, circle, ellipse, line, polyline, polygon, path and text, with
// nested <g> transforms and inherited stroke/fill. Gradients, filters, images
// and fonts are dropped: everything is redrawn in the rough sketch style.

const MAX_PARTS = 200;
const MAX_POINTS = 200;
const MIN_POINTS = 2;
const CURVE_STEP = 8;
const CIRCLE_POINTS = 24;
const DEFAULT_FONT = 16;
const SAME_POINT = 0.01;
const SKIPPED = new Set(['defs', 'style', 'title', 'desc', 'metadata', 'clippath', 'mask', 'pattern', 'symbol',
  'lineargradient', 'radialgradient', 'filter', 'marker', 'script', 'foreignobject', 'image']);

// 2D affine matrix [a b c d e f]: x' = a x + c y + e, y' = b x + d y + f.
type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

interface Paint { stroke?: string; fill?: string; width?: number }
interface Frame { matrix: Matrix; paint: Paint }

function multiply(m: Matrix, n: Matrix): Matrix {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}

function apply(m: Matrix, [x, y]: Point): Point {
  return [round(m[0] * x + m[2] * y + m[4]), round(m[1] * x + m[3] * y + m[5])];
}

const round = (n: number) => Math.round(n * 10) / 10;
const numbers = (text: string) => (text.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);

// transform="translate(10 20) scale(2) rotate(30 5 5) matrix(...)"
function parseTransform(text: string | undefined): Matrix {
  let m = IDENTITY;
  for (const [, name, args] of (text ?? '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = numbers(args);
    const rad = (v[0] ?? 0) * Math.PI / 180;
    let step: Matrix = IDENTITY;
    if (name === 'translate') { step = [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0]; }
    if (name === 'scale') { step = [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0]; }
    if (name === 'matrix' && v.length === 6) { step = v as Matrix; }
    if (name === 'rotate') {
      const [cx, cy] = [v[1] ?? 0, v[2] ?? 0];
      step = multiply(multiply([1, 0, 0, 1, cx, cy], [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    }
    m = multiply(m, step);
  }
  return m;
}

// Attributes, with style="a:b; c:d" overriding them.
function attributes(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, key, , double, single] of text.matchAll(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    out[key.toLowerCase()] = double ?? single;
  }
  for (const rule of (out.style ?? '').split(';')) {
    const [key, value] = rule.split(':').map((s) => s?.trim());
    if (key && value) { out[key.toLowerCase()] = value; }
  }
  return out;
}

function color(value: string | undefined): string | undefined {
  if (value === undefined) { return undefined; }
  if (value === 'currentColor' || value === 'black') { return 'ink'; }
  if (value.startsWith('url(')) { return 'body'; }
  return value;
}

function paintOf(attrs: Record<string, string>, parent: Paint): Paint {
  const width = attrs['stroke-width'] ? parseFloat(attrs['stroke-width']) : undefined;
  return { stroke: color(attrs.stroke) ?? parent.stroke, fill: color(attrs.fill) ?? parent.fill,
    width: Number.isFinite(width) ? width : parent.width };
}

// Sketch style: unpainted shapes get an ink outline and no fill.
function style(paint: Paint, scale: number) {
  const unpainted = paint.stroke === undefined && paint.fill === undefined;
  return { stroke: unpainted ? 'ink' : paint.stroke ?? 'none', fill: paint.fill ?? 'none',
    ...(paint.width === undefined ? {} : { width: round(paint.width * scale) }) };
}

// Keep at most MAX_POINTS, evenly spread.
function thin(points: Point[]): Point[] {
  if (points.length <= MAX_POINTS) { return points; }
  return Array.from({ length: MAX_POINTS }, (_, i) => points[Math.round(i * (points.length - 1) / (MAX_POINTS - 1))]);
}

function line(points: Point[], closed: boolean, s: ReturnType<typeof style>): ShapeElement | null {
  const pts = thin(points);
  if (closed && pts.length >= 3) { return { type: 'polygon', points: pts, ...s }; }
  if (pts.length >= MIN_POINTS) { return { type: 'path', points: pts, ...s, fill: 'none' }; }
  return null;
}

// Each continuous run of a path becomes one part. Straight segments keep
// their corners; curves are sampled every CURVE_STEP units.
function pathParts(d: string, m: Matrix, s: ReturnType<typeof style>): ShapeElement[] {
  const runs: Point[][] = [];
  let run: Point[] = [];
  let last: Point | null = null;
  for (const part of new svgPathProperties(d).getParts()) {
    const start: Point = [part.start.x, part.start.y];
    if (!last || Math.hypot(start[0] - last[0], start[1] - last[1]) > SAME_POINT) {
      if (run.length) { runs.push(run); }
      run = [start];
    }
    if (['L', 'H', 'V', 'Z'].includes(part.details[0])) {
      run.push([part.end.x, part.end.y]);
    } else {
      const steps = Math.max(2, Math.ceil(part.length / CURVE_STEP));
      for (let i = 1; i <= steps; i++) {
        const p = part.getPointAtLength(part.length * i / steps);
        run.push([p.x, p.y]);
      }
    }
    last = [part.end.x, part.end.y];
  }
  if (run.length) { runs.push(run); }

  return runs.flatMap((pts) => {
    const first = pts[0];
    const end = pts[pts.length - 1];
    const closed = pts.length > 2 && Math.hypot(first[0] - end[0], first[1] - end[1]) <= SAME_POINT;
    const shape = line((closed ? pts.slice(0, -1) : pts).map((p) => apply(m, p)), closed, s);
    return shape ? [shape] : [];
  });
}

function ellipsePoints(cx: number, cy: number, rx: number, ry: number): Point[] {
  return Array.from({ length: CIRCLE_POINTS }, (_, i) => {
    const a = i / CIRCLE_POINTS * Math.PI * 2;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as Point;
  });
}

function element(tag: string, a: Record<string, string>, frame: Frame): ShapeElement[] {
  const m = frame.matrix;
  const n = (key: string) => parseFloat(a[key] ?? '0') || 0;
  const axisAligned = m[1] === 0 && m[2] === 0 && m[0] > 0 && m[3] > 0;
  const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
  const s = style(paintOf(a, frame.paint), scale);

  switch (tag) {
    case 'rect': {
      const [x, y, w, h] = [n('x'), n('y'), n('width'), n('height')];
      if (w <= 0 || h <= 0) { return []; }
      if (axisAligned) {
        const [px, py] = apply(m, [x, y]);
        return [{ type: 'rect', x: px, y: py, w: round(w * m[0]), h: round(h * m[3]), ...s }];
      }
      return [{ type: 'polygon', points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((p) => apply(m, p as Point)), ...s }];
    }
    case 'circle':
    case 'ellipse': {
      const rx = tag === 'circle' ? n('r') : n('rx');
      const ry = tag === 'circle' ? n('r') : n('ry');
      if (rx <= 0 || ry <= 0) { return []; }
      if (axisAligned) {
        const [cx, cy] = apply(m, [n('cx'), n('cy')]);
        return [{ type: 'ellipse', cx, cy, w: round(rx * 2 * m[0]), h: round(ry * 2 * m[3]), ...s }];
      }
      return [{ type: 'polygon', points: ellipsePoints(n('cx'), n('cy'), rx, ry).map((p) => apply(m, p)), ...s }];
    }
    case 'line': {
      const [x1, y1] = apply(m, [n('x1'), n('y1')]);
      const [x2, y2] = apply(m, [n('x2'), n('y2')]);
      return [{ type: 'line', x1, y1, x2, y2, ...s, fill: 'none', stroke: s.stroke === 'none' ? 'ink' : s.stroke }];
    }
    case 'polyline':
    case 'polygon': {
      const v = numbers(a.points ?? '');
      const pts: Point[] = [];
      for (let i = 0; i + 1 < v.length; i += 2) { pts.push(apply(m, [v[i], v[i + 1]])); }
      const shape = line(pts, tag === 'polygon', s);
      return shape ? [shape] : [];
    }
    case 'path': return a.d ? pathParts(a.d, m, s) : [];
    default: return [];
  }
}

export function svgToParts(text: string): { size: [number, number]; elements: ShapeElement[] } {
  const root = /<svg\b([^>]*)>/i.exec(text);
  if (!root) { throw new Error('Paste an SVG drawing (it should start with <svg).'); }

  // viewBox sets the size; its origin moves to (0, 0).
  const rootAttrs = attributes(root[1]);
  const box = numbers(rootAttrs.viewbox ?? '');
  const [minX, minY, width, height] = box.length === 4 ? box
    : [0, 0, parseFloat(rootAttrs.width ?? '400') || 400, parseFloat(rootAttrs.height ?? '400') || 400];

  const elements: ShapeElement[] = [];
  const stack: Frame[] = [{ matrix: [1, 0, 0, 1, -minX, -minY], paint: {} }];
  let skipDepth = 0;
  let pendingText: { a: Record<string, string>; frame: Frame; content: string } | null = null;

  const body = text.slice(root.index + root[0].length);
  for (const [, close, rawTag, attrText, selfClose, content] of body.matchAll(/<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>|([^<]+)/g)) {
    if (content !== undefined) {
      if (pendingText && !skipDepth) { pendingText.content += content; }
      continue;
    }
    const tag = rawTag.toLowerCase();

    if (close) {
      if (skipDepth) { if (SKIPPED.has(tag)) { skipDepth--; } continue; }
      if (tag === 'text' && pendingText) {
        const words = pendingText.content.replace(/\s+/g, ' ').trim();
        const { a, frame } = pendingText;
        const size = parseFloat(a['font-size'] ?? '') || DEFAULT_FONT;
        const scale = Math.sqrt(Math.abs(frame.matrix[0] * frame.matrix[3])) || 1;
        const [x, y] = apply(frame.matrix, [parseFloat(a.x ?? '0') || 0, parseFloat(a.y ?? '0') || 0]);
        if (words) { elements.push({ type: 'text', x, y, text: words, size: round(size * scale), color: color(a.fill) ?? frame.paint.fill ?? 'ink' }); }
        pendingText = null;
      }
      if (tag === 'g' || tag === 'svg' || tag === 'a') { stack.pop(); }
      continue;
    }

    if (SKIPPED.has(tag)) { if (!selfClose) { skipDepth++; } continue; }
    if (skipDepth) { continue; }

    const a = attributes(attrText);
    const parent = stack[stack.length - 1];
    const frame: Frame = { matrix: multiply(parent.matrix, parseTransform(a.transform)), paint: paintOf(a, parent.paint) };
    if (tag === 'g' || tag === 'svg' || tag === 'a') { if (!selfClose) { stack.push(frame); } continue; }
    if (tag === 'text') { pendingText = { a, frame, content: '' }; continue; }

    elements.push(...element(tag, a, { matrix: frame.matrix, paint: parent.paint }));
    if (elements.length > MAX_PARTS) { throw new Error(`The SVG has more than ${MAX_PARTS} parts. Ask for a simpler drawing.`); }
  }

  if (!elements.length) { throw new Error('No shapes found in the SVG.'); }
  return { size: [round(width), round(height)], elements };
}

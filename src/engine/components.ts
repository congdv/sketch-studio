import type { DrawingComponent, ElementAnimation, GroupEl, MorphShape, Point, Project, Scene, SceneElement, ShapeElement } from './types.ts';
import { bounds, moveElement, resizeElement, type Bounds } from './geometry.ts';
import { elementAnimations } from './timeline.ts';
import { parseAnimation } from './animation.ts';
import { MAX_GAP, MIN_GAP, isFillStyle } from './hatch.ts';
import { isPen } from './ink.ts';
import { canMorph } from './outline.ts';
import { parseShapeSound } from './soundSettings.ts';

const MAX_ELEMENTS = 200;
const MAX_DIMENSION = 4000;
const MAX_COORDINATE = 10000;
export const COMPONENT_DRAG = 'application/x-sketch-component';

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) { throw new Error('Expected an object'); }
  return value as Record<string, unknown>;
}

function number(value: unknown, name: string, min = -MAX_COORDINATE, max = MAX_COORDINATE): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${name} must be a number between ${min} and ${max}`);
  }
  return value;
}

function text(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length > 2000) { throw new Error(`${name} must be text (up to 2000 characters)`); }
  return value;
}

function point(value: unknown): Point {
  if (!Array.isArray(value) || value.length !== 2) { throw new Error('Expected [x, y]'); }
  return [number(value[0], 'x'), number(value[1], 'y')];
}

// Optional fill pattern fields of a part.
function fillPattern(e: Record<string, unknown>) {
  if (e.fillStyle !== undefined && !isFillStyle(e.fillStyle)) { throw new Error('Unknown fill style'); }
  return {
    ...(e.fillStyle !== undefined ? { fillStyle: e.fillStyle } : {}),
    ...(e.hachureAngle !== undefined ? { hachureAngle: number(e.hachureAngle, 'Hatch angle', -360, 360) } : {}),
    ...(e.hachureGap !== undefined ? { hachureGap: number(e.hachureGap, 'Hatch gap', MIN_GAP, MAX_GAP) } : {}),
  };
}

// Optional pen of a part.
function penField(value: unknown) {
  if (value === undefined) { return {}; }
  if (!isPen(value)) { throw new Error('Unknown pen'); }
  return { pen: value };
}

// A morph target must itself be a valid outline shape; it keeps no timing.
function morphTarget(a: ElementAnimation | undefined): ElementAnimation | undefined {
  if (!a?.morph) { return a; }
  const to = shape({ ...record(a.morph.to), animation: undefined, hidden: undefined, group: undefined });
  if (!canMorph(to)) { throw new Error(`A ${to.type} can't be a morph target`); }
  const { animation: _a, hidden: _h, group: _g, ...bare } = to;
  return { ...a, morph: { ...a.morph, to: bare as MorphShape } };
}

function shape(value: unknown): ShapeElement {
  const e = record(value);
  const animation=morphTarget(parseAnimation(e.animation));
  const sound = parseShapeSound(e.sound);
  const group = e.group === undefined ? {} : { group: text(e.group, 'Group') };
  const hidden = e.hidden === true ? { hidden: true } : {};
  const n = (key: string) => number(e[key], key);
  const positive = (key: string) => number(e[key], key, 0.1, MAX_DIMENSION);
  if (e.type === 'text') {
    return { ...(sound ? { sound } : {}), ...(animation?{animation}:{}),...group,...hidden,type: 'text', x: n('x'), y: n('y'), text: text(e.text, 'Text'),
      size: e.size === undefined ? 32 : positive('size'),
      weight: e.weight === undefined ? 400 : number(e.weight, 'weight', 100, 900),
      color: e.color === undefined ? 'ink' : text(e.color, 'Color') };
  }
  const style = {
    ...(sound ? { sound } : {}),
    ...(animation?{animation}:{}),
    ...group,
    ...hidden,
    ...(e.stroke !== undefined ? { stroke: text(e.stroke, 'Stroke') } : {}),
    ...(e.fill !== undefined ? { fill: text(e.fill, 'Fill') } : {}),
    ...(e.width !== undefined ? { width: number(e.width, 'Stroke width', 0, 100) } : {}),
    ...(e.rough !== undefined ? { rough: number(e.rough, 'Roughness', 0, 10) } : {}),
    ...fillPattern(e),
    ...penField(e.pen),
  };
  switch (e.type) {
    case 'rect': return { ...style, type: 'rect', x: n('x'), y: n('y'), w: positive('w'), h: positive('h') };
    case 'ellipse': return { ...style, type: 'ellipse', cx: n('cx'), cy: n('cy'), w: positive('w'), h: positive('h') };
    case 'line': return { ...style, type: 'line', x1: n('x1'), y1: n('y1'), x2: n('x2'), y2: n('y2') };
    case 'arrow': return { ...style, type: 'arrow', from: point(e.from), to: point(e.to) };
    case 'polygon':
    case 'path': {
      const min = e.type === 'polygon' ? 3 : 2;
      if (!Array.isArray(e.points) || e.points.length < min || e.points.length > 200) {
        throw new Error(`${e.type} needs ${min}–200 points`);
      }
      return { ...style, type: e.type, points: e.points.map(point) };
    }
    default: throw new Error('Unsupported shape type');
  }
}

export function parseComponent(value: unknown): DrawingComponent {
  const c = record(value);
  const size = point(c.size);
  size.forEach((n) => number(n, 'Canvas size', 1, MAX_DIMENSION));
  if (!Array.isArray(c.elements) || c.elements.length > MAX_ELEMENTS) {
    throw new Error(`Component needs an elements array (up to ${MAX_ELEMENTS})`);
  }
  const animation=parseAnimation(c.animation);
  const sound = parseShapeSound(c.sound);
  return { ...(sound ? { sound } : {}), ...(animation?{animation}:{}),id: text(c.id, 'ID'), name: text(c.name, 'Name'), size, elements: c.elements.map(shape) };
}

export function placeComponent(c: DrawingComponent, [x, y]: Point): GroupEl {
  return { ...structuredClone(c), type: 'group', componentId: c.id, x, y, scale: 1, rotation: 0 };
}

// "Map" -> "Map copy", then "Map copy 2", ... so library names stay unique.
function copyName(name: string, library: DrawingComponent[]): string {
  const taken = new Set(library.map((c) => c.name));
  const base = `${name} copy`;
  let candidate = base;
  for (let n = 2; taken.has(candidate); n++) { candidate = `${base} ${n}`; }
  return candidate;
}

// Duplicate a placed component as its own library component, so the two can
// differ. The drawing comes from the library (or the copy itself if it's gone).
export function componentVariant(placed: GroupEl, library: DrawingComponent[], id: string): { component: DrawingComponent; copy: GroupEl } {
  // An edited (detached) copy is its own drawing; a linked one is the library's.
  const source = placed.detached ? undefined : library.find((c) => c.id === placed.componentId);
  const { animation, sound, name, size, elements } = source ?? placed;
  const component: DrawingComponent = { ...(sound ? { sound: { ...sound } } : {}), ...(animation && source ? { animation } : {}), id, name: copyName(name, library),
    size: [...size], elements: structuredClone(elements) };
  const copy: GroupEl = { ...structuredClone(placed), componentId: id, id, name: component.name };
  return { component, copy };
}

// A copy keeps its place. If the component's canvas changed size, the copy is
// rescaled to fit inside its old footprint.
export function syncComponent(p: Project, c: DrawingComponent): Project {
  return { ...p, scenes: p.scenes.map((s) => ({ ...s, elements: s.elements.map((e) => {
    if (e.type !== 'group' || e.componentId !== c.id || e.detached) { return e; }
    const fit = Math.min(e.size[0] / c.size[0], e.size[1] / c.size[1]);
    const animation = e.animation ?? c.animation;
    const sound = e.sound ?? c.sound;
    return { ...e, ...structuredClone(c), scale: e.scale * fit, ...(animation ? { animation } : {}), ...(sound ? { sound } : {}) };
  }) })) };
}

// Save an edit of one placed copy to that copy only. It keeps its place, size and
// timing, and is detached so later library edits don't overwrite it.
export function saveCopy(p: Project, sceneIndex: number, index: number, c: DrawingComponent): Project {
  return { ...p, scenes: p.scenes.map((s, si) => si !== sceneIndex ? s : { ...s, elements: s.elements.map((e, i) => {
    if (i !== index || e.type !== 'group') { return e; }
    const fit = Math.min(e.size[0] / c.size[0], e.size[1] / c.size[1]);
    return { ...e, name: c.name, size: [...c.size], elements: structuredClone(c.elements), scale: e.scale * fit, detached: true };
  }) }) };
}

// How many linked copies of a component exist across all projects.
export function componentUses(projects: Project[], id: string): number {
  return projects.flatMap((p) => p.scenes).flatMap((s) => s.elements)
    .filter((e) => e.type === 'group' && e.componentId === id && !e.detached).length;
}

const CIRCLE_POINTS = 24;

// A placed copy as plain parts in scene coordinates (components cannot nest).
function flatten(g: GroupEl): ShapeElement[] {
  const rad = g.rotation * Math.PI / 180;
  const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
  const map = ([x, y]: Point): Point => [g.x + (x * cos - y * sin) * g.scale, g.y + (x * sin + y * cos) * g.scale];
  const turned = g.rotation % 360 !== 0;
  const width = (w?: number) => w === undefined ? {} : { width: w * g.scale };

  return g.elements.map((e): ShapeElement => {
    const { animation: _skip, ...part } = e;
    void _skip;
    switch (part.type) {
      case 'text': { const [x, y] = map([part.x, part.y]); return { ...part, x, y, size: (part.size ?? 32) * g.scale }; }
      case 'line': { const [x1, y1] = map([part.x1, part.y1]); const [x2, y2] = map([part.x2, part.y2]); return { ...part, ...width(part.width), x1, y1, x2, y2 }; }
      case 'arrow': return { ...part, ...width(part.width), from: map(part.from), to: map(part.to) };
      case 'polygon':
      case 'path': return { ...part, ...width(part.width), points: part.points.map(map) };
      case 'rect': {
        if (!turned) { const [x, y] = map([part.x, part.y]); return { ...part, ...width(part.width), x, y, w: part.w * g.scale, h: part.h * g.scale }; }
        const corners: Point[] = [[part.x, part.y], [part.x + part.w, part.y], [part.x + part.w, part.y + part.h], [part.x, part.y + part.h]];
        return { type: 'polygon', stroke: part.stroke, fill: part.fill, fillStyle: part.fillStyle, hachureAngle: part.hachureAngle, hachureGap: part.hachureGap, rough: part.rough, pen: part.pen, ...width(part.width), points: corners.map(map) };
      }
      case 'ellipse': {
        if (!turned) { const [cx, cy] = map([part.cx, part.cy]); return { ...part, ...width(part.width), cx, cy, w: part.w * g.scale, h: part.h * g.scale }; }
        const ring = Array.from({ length: CIRCLE_POINTS }, (_, i) => {
          const a = i / CIRCLE_POINTS * Math.PI * 2;
          return [part.cx + part.w / 2 * Math.cos(a), part.cy + part.h / 2 * Math.sin(a)] as Point;
        });
        return { type: 'polygon', stroke: part.stroke, fill: part.fill, fillStyle: part.fillStyle, hachureAngle: part.hachureAngle, hachureGap: part.hachureGap, rough: part.rough, pen: part.pen, ...width(part.width), points: ring.map(map) };
      }
    }
  });
}

// Every shape in a scene as plain parts in scene coordinates (placed components opened up).
export function sceneParts(elements: SceneElement[]): ShapeElement[] {
  // Figures are scene-only: components can't hold them.
  return elements.flatMap((e) => e.type === 'group' ? flatten(e) : e.type === 'figure' ? [] : [e]);
}

// Group picked scene elements into one new component, placed where they were.
// Its entrance spans from the first picked start to the last picked end.
export function groupComponent(scene: Scene, indexes: number[], name: string, id: string):
  { elements: SceneElement[]; component: DrawingComponent } {
  const picked = [...new Set(indexes)].sort((a, b) => a - b);
  const items = picked.map((i) => scene.elements[i]);
  const boxes = items.map(bounds);
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const w = Math.max(1, Math.max(...boxes.map((b) => b.x + b.w)) - x);
  const h = Math.max(1, Math.max(...boxes.map((b) => b.y + b.h)) - y);

  const parts = items.flatMap((e) => e.type === 'group' ? flatten(e) : [e])
    .map((e) => { const { animation: _skip, ...part } = moveElement(e, -x, -y) as ShapeElement; void _skip; return part as ShapeElement; });
  const component: DrawingComponent = { id, name, size: [w, h], elements: parts };

  const anims = elementAnimations(scene);
  const start = Math.min(...picked.map((i) => anims[i].start));
  const end = Math.max(...picked.map((i) => anims[i].start + anims[i].duration));
  const instance: GroupEl = { ...placeComponent(component, [x, y]), animation: { ...anims[picked[0]], entrance: 'draw', start, duration: end - start } };

  const rest = scene.elements.filter((_, i) => !picked.includes(i));
  const at = picked[0];
  return { elements: [...rest.slice(0, at), instance, ...rest.slice(at)], component };
}

// Other elements drawn fully inside element `index`, e.g. labels in a box.
export function shapesInside(elements: SceneElement[], index: number): number[] {
  const outer = bounds(elements[index]);
  return elements.flatMap((e, i) => {
    if (i === index) { return []; }
    const b = bounds(e);
    const inside = b.x >= outer.x && b.y >= outer.y && b.x + b.w <= outer.x + outer.w && b.y + b.h <= outer.y + outer.h;
    return inside ? [i] : [];
  });
}

// Union box of some elements.
function unionBox(items: SceneElement[]): Bounds {
  const boxes = items.map(bounds);
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(1, Math.max(...boxes.map((b) => b.x + b.w)) - x), h: Math.max(1, Math.max(...boxes.map((b) => b.y + b.h)) - y) };
}

// Picked parts of a component as a small drawing at the origin, e.g. to refine with AI.
export function partsOf(elements: ShapeElement[], indexes: number[], name: string): DrawingComponent {
  const picked = [...new Set(indexes)].sort((a, b) => a - b).map((i) => elements[i]);
  const box = unionBox(picked);
  return { id: 'parts', name, size: [box.w, box.h], elements: picked.map((e) => moveElement(e, -box.x, -box.y) as ShapeElement) };
}

// Replace picked parts with a new drawing, fitted (proportions kept) and centred in their box.
export function replaceParts(elements: ShapeElement[], indexes: number[], drawing: { size: [number, number]; elements: ShapeElement[] }): ShapeElement[] {
  const picked = [...new Set(indexes)].sort((a, b) => a - b);
  const box = unionBox(picked.map((i) => elements[i]));
  const [w, h] = drawing.size;
  const s = Math.min(box.w / w, box.h / h);
  const to: Bounds = { x: box.x + (box.w - w * s) / 2, y: box.y + (box.h - h * s) / 2, w: w * s, h: h * s };
  const from: Bounds = { x: 0, y: 0, w, h };
  const fresh = drawing.elements.map((e) => resizeElement(e, from, to) as ShapeElement);
  const rest = elements.filter((_, i) => !picked.includes(i));
  return [...rest.slice(0, picked[0]), ...fresh, ...rest.slice(picked[0])];
}

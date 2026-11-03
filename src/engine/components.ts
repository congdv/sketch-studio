import type { DrawingComponent, GroupEl, Point, Project, ShapeElement } from './types.ts';
import { parseAnimation } from './animation.ts';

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

function shape(value: unknown): ShapeElement {
  const e = record(value);
  const animation=parseAnimation(e.animation);
  const n = (key: string) => number(e[key], key);
  const positive = (key: string) => number(e[key], key, 0.1, MAX_DIMENSION);
  if (e.type === 'text') {
    return { ...(animation?{animation}:{}),type: 'text', x: n('x'), y: n('y'), text: text(e.text, 'Text'),
      size: e.size === undefined ? 32 : positive('size'),
      weight: e.weight === undefined ? 400 : number(e.weight, 'weight', 100, 900),
      color: e.color === undefined ? 'ink' : text(e.color, 'Color') };
  }
  const style = {
    ...(animation?{animation}:{}),
    ...(e.stroke !== undefined ? { stroke: text(e.stroke, 'Stroke') } : {}),
    ...(e.fill !== undefined ? { fill: text(e.fill, 'Fill') } : {}),
    ...(e.width !== undefined ? { width: number(e.width, 'Stroke width', 0, 100) } : {}),
    ...(e.rough !== undefined ? { rough: number(e.rough, 'Roughness', 0, 10) } : {}),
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
  return { ...(animation?{animation}:{}),id: text(c.id, 'ID'), name: text(c.name, 'Name'), size, elements: c.elements.map(shape) };
}

export function placeComponent(c: DrawingComponent, [x, y]: Point): GroupEl {
  return { ...structuredClone(c), type: 'group', componentId: c.id, x, y, scale: 1, rotation: 0 };
}

export function syncComponent(p: Project, c: DrawingComponent): Project {
  return { ...p, scenes: p.scenes.map((s) => ({ ...s, elements: s.elements.map((e) =>
    e.type === 'group' && e.componentId === c.id ? { ...e, ...structuredClone(c), ...((e.animation??c.animation)?{animation:e.animation??c.animation}:{}) } : e) })) };
}

// How many placed copies of a component exist across all projects.
export function componentUses(projects: Project[], id: string): number {
  return projects.flatMap((p) => p.scenes).flatMap((s) => s.elements)
    .filter((e) => e.type === 'group' && e.componentId === id).length;
}

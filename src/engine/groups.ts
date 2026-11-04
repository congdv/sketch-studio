import type { DrawingComponent, Point, SceneElement, ShapeElement } from './types.ts';
import { resizeElement } from './geometry.ts';

// Simple groups: parts tagged with the same group name are picked together.
// Only a tag, so drawing, timing and saving work as before.

const PREFIX = 'Group ';

export function groupName(e: SceneElement): string | undefined {
  return 'group' in e && typeof e.group === 'string' ? e.group : undefined;
}

// Tag picked parts with the next free "Group N" name.
export function groupParts<T extends SceneElement>(elements: T[], indexes: number[]): T[] {
  const used = new Set(elements.map(groupName));
  let n = 1;
  while (used.has(`${PREFIX}${n}`)) { n++; }
  const name = `${PREFIX}${n}`;
  return elements.map((e, i) => indexes.includes(i) && e.type !== 'group' ? { ...e, group: name } : e);
}

export function ungroupParts<T extends SceneElement>(elements: T[], name: string): T[] {
  return elements.map((e) => {
    if (groupName(e) !== name) { return e; }
    const { group: _drop, ...rest } = e as T & { group?: string };
    void _drop;
    return rest as T;
  });
}

// The part and every other part in its group.
export function groupMembers(elements: SceneElement[], index: number): number[] {
  const name = groupName(elements[index]);
  if (!name) { return [index]; }
  return elements.flatMap((e, i) => groupName(e) === name ? [i] : []);
}

// Insert a copy of a library component's parts (top-left at `point`, else centred), shrunk to fit
// the canvas if needed, as one new group with automatic timing.
export function insertParts(elements: ShapeElement[], c: DrawingComponent, point: Point | null, canvas: [number, number]):
  { elements: ShapeElement[]; indexes: number[] } {
  const [w, h] = c.size;
  const s = Math.min(1, canvas[0] / w, canvas[1] / h);
  const from = { x: 0, y: 0, w, h };
  const [x, y] = point ?? [(canvas[0] - w * s) / 2, (canvas[1] - h * s) / 2];
  const to = { x, y, w: w * s, h: h * s };
  const copies = c.elements.map((e) => {
    const { animation: _drop, ...part } = resizeElement(e, from, to) as ShapeElement;
    void _drop;
    return part as ShapeElement;
  });
  const indexes = copies.map((_, i) => elements.length + i);
  return { elements: groupParts([...elements, ...copies], indexes), indexes };
}

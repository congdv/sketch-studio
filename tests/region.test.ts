import { test } from 'node:test';
import assert from 'node:assert/strict';
import { regionAt } from '../src/engine/region.ts';
import type { GroupEl, Point, ShapeElement } from '../src/engine/types.ts';
import { sceneParts } from '../src/engine/components.ts';

const SIZE: [number, number] = [400, 400];
const box = (pts: Point[]) => {
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};
const near = (a: number, b: number, tolerance = 6) => Math.abs(a - b) <= tolerance;

test('a click inside a rectangle fills up to its outline', () => {
  const parts: ShapeElement[] = [{ type: 'rect', x: 100, y: 100, w: 120, h: 80, width: 3 }];
  const area = regionAt(parts, [150, 140], SIZE);
  assert.ok(area, 'found an area');
  const b = box(area);
  assert.ok(near(b.x0, 100) && near(b.y0, 100) && near(b.x1, 220) && near(b.y1, 180), JSON.stringify(b));
  assert.ok(area.length <= 200, 'fits the polygon limit');
});

test('an open area gives null', () => {
  const parts: ShapeElement[] = [{ type: 'path', points: [[100, 100], [200, 100], [200, 200]] }];
  assert.equal(regionAt(parts, [150, 150], SIZE), null);
  assert.equal(regionAt([], [150, 150], SIZE), null);
});

test('clicking on a line gives null', () => {
  const parts: ShapeElement[] = [{ type: 'rect', x: 100, y: 100, w: 120, h: 80, width: 3 }];
  assert.equal(regionAt(parts, [100, 140], SIZE), null);
});

test('two areas split by a line fill only the clicked side', () => {
  const parts: ShapeElement[] = [
    { type: 'rect', x: 100, y: 100, w: 200, h: 100 },
    { type: 'line', x1: 200, y1: 100, x2: 200, y2: 200 },
  ];
  const b = box(regionAt(parts, [260, 150], SIZE)!);
  assert.ok(near(b.x0, 200) && near(b.x1, 300), JSON.stringify(b));
});

test('a freehand loop with a small gap still closes', () => {
  const ring: Point[] = Array.from({ length: 40 }, (_, i) => {
    const a = i / 40 * Math.PI * 2;
    return [200 + 80 * Math.cos(a), 200 + 60 * Math.sin(a)];
  });
  const parts: ShapeElement[] = [{ type: 'path', points: ring, width: 3 }];
  const b = box(regionAt(parts, [200, 200], SIZE)!);
  assert.ok(near(b.x0, 120, 8) && near(b.x1, 280, 8), JSON.stringify(b));
});

test('a placed component is filled in scene coordinates', () => {
  const group: GroupEl = { type: 'group', componentId: 'c', id: 'c', name: 'C', size: [100, 100], x: 100, y: 100, rotation: 0, scale: 2,
    elements: [{ type: 'rect', x: 0, y: 0, w: 50, h: 50 }] };
  const b = box(regionAt(sceneParts([group]), [150, 150], SIZE)!);
  assert.ok(near(b.x0, 100) && near(b.x1, 200), JSON.stringify(b));
});

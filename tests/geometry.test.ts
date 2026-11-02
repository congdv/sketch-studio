import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bounds, moveElement } from '../src/engine/geometry.ts';
import type { SceneElement } from '../src/engine/types.ts';

const shapes: SceneElement[] = [
  { type: 'rect', x: 10, y: 20, w: 40, h: 60 },
  { type: 'ellipse', cx: 30, cy: 50, w: 40, h: 60 },
  { type: 'line', x1: 10, y1: 20, x2: 50, y2: 80 },
  { type: 'arrow', from: [10, 20], to: [50, 80] },
  { type: 'polygon', points: [[10, 20], [50, 20], [30, 80]] },
  { type: 'path', points: [[10, 20], [50, 80]] },
  { type: 'text', x: 10, y: 20, text: 'Label' },
];

for (const shape of shapes) {
  test(`dragging ${shape.type} moves the whole shape without changing its source`, () => {
    const original = structuredClone(shape);
    const before = bounds(shape);
    const moved = moveElement(shape, 25, -15);
    const after = bounds(moved);
    assert.equal(after.x, before.x + 25);
    assert.equal(after.y, before.y - 15);
    assert.equal(after.w, before.w);
    assert.equal(after.h, before.h);
    assert.deepEqual(shape, original);
  });
}

test('selection bounds enclose reversed lines', () => {
  assert.deepEqual(bounds({ type: 'line', x1: 50, y1: 80, x2: 10, y2: 20 }),
    { x: 10, y: 20, w: 40, h: 60 });
});

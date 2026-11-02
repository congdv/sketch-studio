import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bounds, moveElement, shapePoints, movePoint, insertPoint, removePoint, nearestSegment } from '../src/engine/geometry.ts';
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

const path: SceneElement = { type: 'path', points: [[0, 0], [100, 0], [100, 100]], stroke: 'ink' };
const polygon: SceneElement = { type: 'polygon', points: [[0, 0], [100, 0], [100, 100]] };
const line: SceneElement = { type: 'line', x1: 0, y1: 0, x2: 50, y2: 0 };
const arrow: SceneElement = { type: 'arrow', from: [0, 0], to: [0, 50] };

test('points exist for line-like shapes only', () => {
  assert.deepEqual(shapePoints(line), [[0, 0], [50, 0]]);
  assert.deepEqual(shapePoints(arrow), [[0, 0], [0, 50]]);
  assert.equal(shapePoints(path)?.length, 3);
  assert.equal(shapePoints({ type: 'rect', x: 0, y: 0, w: 5, h: 5 }), null);
});

test('movePoint changes one point on every point-based shape', () => {
  assert.deepEqual((movePoint(path, 1, [90, 10]) as { points: unknown }).points, [[0, 0], [90, 10], [100, 100]]);
  assert.deepEqual(movePoint(line, 1, [60, 5]), { type: 'line', x1: 0, y1: 0, x2: 60, y2: 5 });
  assert.deepEqual(movePoint(arrow, 0, [5, 5]), { type: 'arrow', from: [5, 5], to: [0, 50] });
});

test('insertPoint splits a segment, including a polygon closing edge', () => {
  assert.deepEqual((insertPoint(path, 0, [50, 0]) as { points: unknown }).points, [[0, 0], [50, 0], [100, 0], [100, 100]]);
  assert.deepEqual((insertPoint(polygon, 2, [50, 50]) as { points: unknown }).points, [[0, 0], [100, 0], [100, 100], [50, 50]]);
  assert.equal(insertPoint(line, 0, [25, 0]), line);
});

test('removePoint keeps shapes valid', () => {
  assert.equal((removePoint(path, 1) as { points: unknown[] }).points.length, 2);
  assert.equal(removePoint({ type: 'path', points: [[0, 0], [1, 1]] }, 0).type, 'path');
  assert.equal((removePoint({ type: 'path', points: [[0, 0], [1, 1]] }, 0) as { points: unknown[] }).points.length, 2);
  assert.equal((removePoint(polygon, 0) as { points: unknown[] }).points.length, 3);
  assert.equal(removePoint(line, 0), line);
});

test('nearestSegment finds the closest edge and its distance', () => {
  assert.deepEqual(nearestSegment(path, [50, 4]), { index: 0, distance: 4 });
  assert.deepEqual(nearestSegment(path, [96, 50]), { index: 1, distance: 4 });
  assert.equal(nearestSegment(polygon, [40, 40])?.index, 2);
  assert.equal(nearestSegment({ type: 'rect', x: 0, y: 0, w: 5, h: 5 }, [1, 1]), null);
});

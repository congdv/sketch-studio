import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bounds, moveElement, shapePoints, movePoint, insertPoint, removePoint, nearestSegment, Corner, dragBox, locksAspect, resizeElement, boxBetween, elementsInBox, restyle, resizeMany, unionBounds, hasCorners } from '../src/engine/geometry.ts';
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

const close = (a: number, b: number) => Math.abs(a - b) < 0.001;
const sameBox = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  close(a.x, b.x) && close(a.y, b.y) && close(a.w, b.w) && close(a.h, b.h);

test('dragBox keeps the opposite corner fixed', () => {
  const from = { x: 100, y: 100, w: 200, h: 100 };
  assert.deepEqual(dragBox(from, Corner.SE, [400, 300], false), { x: 100, y: 100, w: 300, h: 200 });
  assert.deepEqual(dragBox(from, Corner.NW, [50, 80], false), { x: 50, y: 80, w: 250, h: 120 });
  assert.deepEqual(dragBox(from, Corner.NE, [350, 50], false), { x: 100, y: 50, w: 250, h: 150 });
});

test('dragBox can keep proportions and never collapses', () => {
  const from = { x: 0, y: 0, w: 200, h: 100 };
  const locked = dragBox(from, Corner.SE, [400, 150], true);
  assert.equal(locked.w / locked.h, 2);
  const tiny = dragBox(from, Corner.SE, [-50, -50], false);
  assert.ok(tiny.w >= 4 && tiny.h >= 4 && tiny.x === 0 && tiny.y === 0);
});

test('resizeElement maps shapes into the new box', () => {
  const to = { x: 10, y: 20, w: 400, h: 50 };
  const rect = { type: 'rect' as const, x: 100, y: 100, w: 200, h: 100 };
  assert.ok(sameBox(bounds(resizeElement(rect, bounds(rect), to)), to));
  const line = { type: 'line' as const, x1: 0, y1: 0, x2: 100, y2: 100 };
  assert.ok(sameBox(bounds(resizeElement(line, bounds(line), to)), to));
  const path = { type: 'path' as const, points: [[0, 0], [50, 80], [100, 20]] as [number, number][] };
  assert.ok(sameBox(bounds(resizeElement(path, bounds(path), to)), to));
});

test('resizeElement scales text and components evenly', () => {
  const text = { type: 'text' as const, x: 100, y: 100, text: 'Hello', size: 32 };
  const tb = bounds(text);
  const bigText = resizeElement(text, tb, { x: tb.x, y: tb.y, w: tb.w * 2, h: tb.h * 2 });
  assert.ok(bigText.type === 'text' && bigText.size === 64);
  assert.ok(sameBox(bounds(bigText), { x: tb.x, y: tb.y, w: tb.w * 2, h: tb.h * 2 }));
  const group = { type: 'group' as const, id: 'c', componentId: 'c', name: 'C', size: [200, 100] as [number, number],
    x: 50, y: 50, scale: 1, rotation: 0, elements: [] };
  const gb = bounds(group);
  const half = resizeElement(group, gb, { x: 50, y: 50, w: 100, h: 50 });
  assert.ok(half.type === 'group' && half.scale === 0.5);
  assert.ok(sameBox(bounds(half), { x: 50, y: 50, w: 100, h: 50 }));
  assert.equal(locksAspect(group), true);
  assert.equal(locksAspect(text), true);
  assert.equal(locksAspect({ type: 'rect', x: 0, y: 0, w: 1, h: 1 }), false);
});

test('elementsInBox picks everything the selection box touches', () => {
  const a = { type: 'rect' as const, x: 0, y: 0, w: 50, h: 50 };
  const b = { type: 'rect' as const, x: 100, y: 100, w: 50, h: 50 };
  const c = { type: 'ellipse' as const, cx: 400, cy: 400, w: 20, h: 20 };
  assert.deepEqual(elementsInBox([a, b, c], boxBetween([40, 40], [120, 120])), [0, 1]);
  assert.deepEqual(elementsInBox([a, b, c], boxBetween([120, 120], [40, 40])), [0, 1], 'any drag direction');
  assert.deepEqual(elementsInBox([a, b, c], boxBetween([200, 200], [300, 300])), []);
});

test('restyle changes only the picked shapes, and only what applies to each', () => {
  const rect = { type: 'rect' as const, x: 0, y: 0, w: 10, h: 10, stroke: 'ink' };
  const line = { type: 'line' as const, x1: 0, y1: 0, x2: 5, y2: 5 };
  const text = { type: 'text' as const, x: 0, y: 0, text: 'a' };
  const group = { type: 'group' as const, id: 'c', componentId: 'c', name: 'C', size: [1, 1] as [number, number], x: 0, y: 0, scale: 1, rotation: 0, elements: [] };
  const other = { type: 'rect' as const, x: 0, y: 0, w: 1, h: 1 };
  const out = restyle([rect, line, text, group, other], [0, 1, 2, 3], { stroke: 'red', fill: 'blue', width: 5, color: 'green' });
  assert.deepEqual(out[0], { ...rect, stroke: 'red', fill: 'blue', width: 5 });
  assert.deepEqual(out[1], { ...line, stroke: 'red', width: 5 }, 'lines have no fill');
  assert.deepEqual(out[2], { ...text, color: 'green' });
  assert.deepEqual(out[3], group, 'components unchanged');
  assert.deepEqual(out[4], other, 'not picked');
});

test('resizeMany scales picked shapes together, keeping their layout', () => {
  const a = { type: 'rect' as const, x: 0, y: 0, w: 100, h: 100 };
  const b = { type: 'text' as const, x: 100, y: 200, text: 'Hi', size: 40 };
  const keep = { type: 'ellipse' as const, cx: 500, cy: 500, w: 10, h: 10 };
  const list = [a, b, keep];
  const from = unionBounds(list, [0, 1]);
  const to = { x: from.x, y: from.y, w: from.w / 2, h: from.h / 2 };
  const out = resizeMany(list, [0, 1], from, to);
  assert.ok(sameBox(bounds(out[0]), { x: 0, y: 0, w: 50, h: 50 }));
  assert.ok(out[1].type === 'text' && out[1].size === 20, 'text shrinks with the pick');
  assert.ok(sameBox(unionBounds(out, [0, 1]), to));
  assert.deepEqual(out[2], keep);
});

test('restyle sets text weight only on text', () => {
  const text = { type: 'text' as const, x: 0, y: 0, text: 'a' };
  const rect = { type: 'rect' as const, x: 0, y: 0, w: 1, h: 1 };
  const out = restyle([text, rect], [0, 1], { weight: 700 });
  assert.equal(out[0].type === 'text' && out[0].weight, 700);
  assert.deepEqual(out[1], rect);
});

test('lines and arrows are reshaped by their end points, not resize corners', () => {
  assert.equal(hasCorners({ type: 'arrow', from: [200, 200], to: [200, 320] }), false);
  assert.equal(hasCorners({ type: 'line', x1: 0, y1: 0, x2: 10, y2: 10 }), false);
  assert.equal(hasCorners({ type: 'rect', x: 0, y: 0, w: 1, h: 1 }), true);
  assert.equal(hasCorners({ type: 'path', points: [[0, 0], [5, 5]] }), true);
});

test('hidden shapes are skipped by area select', () => {
  const shown: SceneElement = { type: 'rect', x: 0, y: 0, w: 10, h: 10 };
  const hidden: SceneElement = { type: 'rect', x: 0, y: 0, w: 10, h: 10, hidden: true };
  assert.deepEqual(elementsInBox([shown, hidden], { x: 0, y: 0, w: 20, h: 20 }), [0]);
});

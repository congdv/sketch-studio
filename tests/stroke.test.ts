import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simplifyStroke, strokeToPath } from '../src/engine/stroke.ts';
import type { Point } from '../src/engine/types.ts';

test('simplify collapses a straight run of points to its ends', () => {
  const line: Point[] = [[0, 0], [10, 0.2], [20, 0], [30, -0.2], [40, 0]];
  assert.deepEqual(simplifyStroke(line), [[0, 0], [40, 0]]);
});

test('simplify keeps the corner of an L shape', () => {
  const corner: Point[] = [[0, 0], [20, 0], [40, 0], [40, 20], [40, 40]];
  assert.deepEqual(simplifyStroke(corner), [[0, 0], [40, 0], [40, 40]]);
});

test('stroke becomes a path with the chosen look', () => {
  const el = strokeToPath([[0, 0], [30, 0], [30, 30]], { color: 'red', width: 5 });
  assert.ok(el);
  assert.equal(el.type, 'path');
  assert.equal(el.stroke, 'red');
  assert.equal(el.width, 5);
  assert.equal(el.points.length, 3);
});

test('a tap or tiny scribble makes no stroke', () => {
  assert.equal(strokeToPath([[5, 5]], { color: 'ink', width: 3 }), null);
  assert.equal(strokeToPath([[5, 5], [6, 5], [5, 6]], { color: 'ink', width: 3 }), null);
});

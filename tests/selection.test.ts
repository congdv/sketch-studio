import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepSelection } from '../src/engine/selection.ts';
import type { Project } from '../src/engine/types.ts';

const rect = { type: 'rect' as const, x: 0, y: 0, w: 10, h: 10 };
const project = (counts: number[]): Project => ({ id: 'p', name: 'P', size: [100, 100],
  scenes: counts.map((n) => ({ caption: '', elements: Array.from({ length: n }, () => rect) })) });

test('a reload from disk keeps the picked shape when it still exists', () => {
  assert.equal(keepSelection(2, project([3]), 0), 2);
});

test('a reload drops the pick when that shape or scene is gone', () => {
  assert.equal(keepSelection(2, project([2]), 0), null);
  assert.equal(keepSelection(0, project([3]), 4), null);
  assert.equal(keepSelection(null, project([3]), 0), null);
});

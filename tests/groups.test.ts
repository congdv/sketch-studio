import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupMembers, groupParts, groupName, insertParts, ungroupParts } from '../src/engine/groups.ts';
import { parseComponent } from '../src/engine/components.ts';
import type { ShapeElement } from '../src/engine/types.ts';

const rect = (x: number): ShapeElement => ({ type: 'rect', x, y: 0, w: 10, h: 10 });

test('groupParts tags picked parts with a new group name', () => {
  const parts = groupParts([rect(0), rect(10), rect(20)], [0, 2]);
  assert.equal(groupName(parts[0]), 'Group 1');
  assert.equal(groupName(parts[2]), 'Group 1');
  assert.equal(groupName(parts[1]), undefined);
  const again = groupParts(parts, [1]);
  assert.equal(groupName(again[1]), 'Group 2', 'next free name');
});

test('groupMembers expands a part to its whole group', () => {
  const parts = groupParts([rect(0), rect(10), rect(20)], [0, 2]);
  assert.deepEqual(groupMembers(parts, 2), [0, 2]);
  assert.deepEqual(groupMembers(parts, 1), [1]);
});

test('ungroupParts removes the tag from that group only', () => {
  const parts = groupParts(groupParts([rect(0), rect(10), rect(20)], [0, 1]), [2]);
  const out = ungroupParts(parts, 'Group 1');
  assert.equal(groupName(out[0]), undefined);
  assert.equal(groupName(out[2]), 'Group 2');
});

test('group tags survive saving a component', () => {
  const parts = groupParts([rect(0), rect(10)], [0, 1]);
  const saved = parseComponent({ id: 'c', name: 'C', size: [100, 100], elements: parts });
  assert.equal(groupName(saved.elements[1]), 'Group 1');
  assert.throws(() => parseComponent({ id: 'c', name: 'C', size: [100, 100], elements: [{ ...rect(0), group: 5 }] }));
});

test('insertParts adds a library component as one picked group of plain parts', () => {
  const lib = { id: 'l', name: 'Leaf', size: [100, 50] as [number, number], elements: [
    { type: 'rect' as const, x: 0, y: 0, w: 100, h: 50, animation: { entrance: 'fade' as const, start: 900, duration: 300, motion: 'none' as const, amount: 3, period: 2000 } },
    { type: 'text' as const, x: 10, y: 40, text: 'leaf' },
  ] };
  const existing = [rect(0)];
  const { elements, indexes } = insertParts(existing, lib, [200, 100], [400, 400]);
  assert.deepEqual(indexes, [1, 2]);
  assert.deepEqual(elements[0], existing[0]);
  assert.ok(elements[1].type === 'rect' && elements[1].x === 200 && elements[1].y === 100, 'placed at the point');
  assert.equal(groupName(elements[1]), groupName(elements[2]));
  assert.ok(groupName(elements[1]));
  assert.equal(elements[1].animation, undefined, 'starts with automatic timing');
});

test('insertParts shrinks a large component to fit the canvas', () => {
  const big = { id: 'b', name: 'Big', size: [800, 400] as [number, number], elements: [{ type: 'rect' as const, x: 0, y: 0, w: 800, h: 400 }] };
  const { elements } = insertParts([], big, [0, 0], [400, 400]);
  const r = elements[0];
  assert.ok(r.type === 'rect' && r.w <= 400 && r.h <= 400 && Math.abs(r.w / r.h - 2) < 0.001);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupMembers, groupParts, groupName, ungroupParts } from '../src/engine/groups.ts';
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

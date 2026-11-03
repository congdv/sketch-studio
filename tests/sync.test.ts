import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changes } from '../src/store/sync.ts';

test('changes lists only new, edited and removed items', () => {
  const a = { id: 'a', v: 1 }, b = { id: 'b', v: 1 }, c = { id: 'c', v: 1 };
  const saved = new Map([['a', JSON.stringify(a)], ['b', JSON.stringify(b)]]);
  const next = changes(saved, [a, { ...c }, { id: 'b', v: 2 }]);
  assert.deepEqual(next.put.map(x => x.id), ['c', 'b']);
  assert.deepEqual(next.remove, []);
  assert.deepEqual(changes(saved, [a]).remove, ['b']);
  assert.deepEqual(changes(saved, [a, b]), { put: [], remove: [] });
});

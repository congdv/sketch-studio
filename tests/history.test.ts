import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyHistory, record, redo, undo } from '../src/engine/history.ts';

test('undo and redo walk back and forth through recorded states', () => {
  let h = emptyHistory<string>();
  h = record(h, 'a', 0);
  h = record(h, 'b', 1000);
  const u1 = undo(h, 'c')!;
  assert.equal(u1.value, 'b');
  const u2 = undo(u1.history, 'b')!;
  assert.equal(u2.value, 'a');
  assert.equal(undo(u2.history, 'a'), null);
  const r1 = redo(u2.history, 'a')!;
  assert.equal(r1.value, 'b');
  assert.equal(redo(r1.history, 'b')!.value, 'c');
});

test('quick successive changes merge into one step', () => {
  let h = emptyHistory<number>();
  h = record(h, 1, 0);
  h = record(h, 2, 100);
  h = record(h, 3, 200);
  const u = undo(h, 4)!;
  assert.equal(u.value, 1, 'a drag is one step');
  assert.equal(undo(u.history, 1), null);
});

test('a new change clears redo and history is capped', () => {
  let h = emptyHistory<number>();
  h = record(h, 1, 0);
  const u = undo(h, 2)!;
  h = record(u.history, 1, 5000);
  assert.equal(redo(h, 3), null);
  let big = emptyHistory<number>();
  for (let i = 0; i < 150; i++) { big = record(big, i, i * 1000); }
  assert.equal(big.past.length, 100);
});

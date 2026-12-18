import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playStart } from '../src/engine/playFrom.ts';

// Scene 2 of three: starts at 4 s, lasts 6 s.
const scene = { offset: 4000, duration: 6000 };

test('starts at the playhead when it sits inside the scene', () => {
  assert.equal(playStart(scene, 7000), 7000);
});

test('starts at the scene start when the playhead is elsewhere', () => {
  assert.equal(playStart(scene, 1000), 4000);
  assert.equal(playStart(scene, 12000), 4000);
});

test('starts at the scene start when the playhead is at the very end', () => {
  assert.equal(playStart(scene, 9990), 4000);
});

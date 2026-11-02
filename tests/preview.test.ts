import { test } from 'node:test';
import assert from 'node:assert/strict';
import { previewTimeline } from '../src/engine/preview.ts';
import type { ElementAnimation, SceneElement } from '../src/engine/types.ts';

const shape: SceneElement = { type: 'rect', x: 300, y: 400, w: 100, h: 50, stroke: 'blue', fill: 'none' };
const anim = (patch: Partial<ElementAnimation> = {}): ElementAnimation =>
  ({ entrance: 'fade', start: 5000, duration: 1000, motion: 'none', amount: 3, period: 2000, ...patch });

test('preview ignores the start offset so the entrance begins at once', () => {
  const { timeline } = previewTimeline(shape, anim());
  assert.ok(timeline.frame(0).includes('opacity="0"'));
  assert.ok(timeline.frame(500).includes('opacity="0.5"'));
});

test('preview length covers entrance, loop motion and a closing hold', () => {
  const still = previewTimeline(shape, anim());
  const moving = previewTimeline(shape, anim({ motion: 'sway' }));
  assert.ok(still.duration > 1000);
  assert.equal(moving.duration - still.duration, 2000);
});

test('preview crops to the shape wherever it sits on the stage', () => {
  const { timeline } = previewTimeline(shape, anim());
  assert.ok(timeline.frame(1000).includes('viewBox="0 0 140 90"'));
});

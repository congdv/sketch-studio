import { test } from 'node:test';
import assert from 'node:assert/strict';
import { componentPreview, previewTimeline } from '../src/engine/preview.ts';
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

test('componentPreview plays the whole component on its own canvas', () => {
  const anim = (start: number) => ({ entrance: 'draw' as const, start, duration: 500, motion: 'none' as const, amount: 3, period: 2400 });
  const c = { id: 'c', name: 'Map', size: [300, 200] as [number, number], elements: [
    { type: 'text' as const, x: 10, y: 40, text: 'FIRST', animation: anim(0) },
    { type: 'text' as const, x: 10, y: 90, text: 'LAST', animation: anim(4000) },
  ] };
  const { timeline, duration } = componentPreview(c);
  assert.ok(duration >= 4500, 'long enough for every part');
  assert.ok(timeline.frame(0).includes('viewBox="0 0 300 200"'));
  assert.ok(/<g opacity="1"><text[^>]*>LAST</.test(timeline.frame(duration)));
  assert.ok(!/<g opacity="1"><text[^>]*>LAST</.test(timeline.frame(1000)));
  const quick = componentPreview(c, { ...anim(0), duration: 1000 });
  assert.ok(quick.duration < duration, 'its own motion setting wins');
});

test('preview plays the exit too, shifted like the entrance', () => {
  const leaving = anim({ exit: 'fade', exitStart: 7000, exitDuration: 1000 });
  const { timeline, duration } = previewTimeline(shape, leaving);
  assert.ok(duration >= 3000, 'covers 2s on screen plus the 1s exit');
  assert.ok(timeline.frame(2500).includes('opacity="0.5"'));
});

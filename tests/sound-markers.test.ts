import test from 'node:test';
import assert from 'node:assert/strict';
import * as sounds from '../src/engine/sounds.ts';
import { DEFAULT_ANIMATION, shiftTiming } from '../src/engine/timeline.ts';
import type { Scene, SoundEffects } from '../src/engine/types.ts';

const settings: SoundEffects = { enabled: true, volume: 0.2 };
function scene(): Scene {
  return { caption: '', duration: 2000, elements: [
    { type: 'rect', x: 0, y: 0, w: 20, h: 20, animation: { ...DEFAULT_ANIMATION, entrance: 'pop', start: 400 } },
    { type: 'rect', x: 0, y: 0, w: 20, h: 20, sound: { choice: 'auto', volume: 0.5 }, animation: { ...DEFAULT_ANIMATION, entrance: 'pop', start: 400, move: { start: 1950, duration: 100, by: [10, 0] } } },
  ] };
}

test('sound markers retain each owning shape even when playback coalesces their sounds', () => {
  assert.equal(typeof sounds.sceneSoundEvents, 'function');
  const s = scene();
  const markers = sounds.sceneSoundEvents(s, settings);
  assert.deepEqual(markers.map(m => [m.elementIndex, m.kind, m.start, m.duration, m.volume]), [
    [0, 'pop', 400, 180, 0.2], [1, 'pop', 400, 180, 0.1], [1, 'whoosh', 1950, 50, 0.1],
  ]);
  const playback = sounds.soundEvents({ id: 'p', name: 'P', size: [100, 100], soundEffects: settings, scenes: [s] });
  assert.equal(playback.length, 2);
  assert.equal(playback[0].volume, 0.2);
});

test('sound markers follow shape timing and sound selections without changing animation', () => {
  const s = scene();
  s.elements = shiftTiming(s, [0], 200);
  s.elements[0].sound = { choice: 'boop', volume: 1 };
  const before = structuredClone(s);
  assert.deepEqual(sounds.sceneSoundEvents(s, settings).filter(m => m.elementIndex === 0).map(m => [m.kind, m.start]), [['boop', 600]]);
  assert.deepEqual(s, before);
  s.elements[0].sound.choice = 'off';
  assert.equal(sounds.sceneSoundEvents(s, settings).some(m => m.elementIndex === 0), false);
});

test('disabled and inaudible effects have no timeline markers', () => {
  assert.deepEqual(sounds.sceneSoundEvents(scene()), []);
  assert.deepEqual(sounds.sceneSoundEvents(scene(), { enabled: false, volume: 1 }), []);
  assert.deepEqual(sounds.sceneSoundEvents(scene(), { enabled: true, volume: 0 }), []);
});

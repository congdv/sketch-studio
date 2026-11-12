import test from 'node:test';
import assert from 'node:assert/strict';
import { soundEvents } from '../src/engine/sounds.ts';
import { DEFAULT_ANIMATION, shiftTiming } from '../src/engine/timeline.ts';
import type { Project, SceneElement } from '../src/engine/types.ts';

const rect = (patch: Partial<SceneElement> = {}): SceneElement => ({ type: 'rect', x: 0, y: 0, w: 20, h: 20, ...patch } as SceneElement);
function project(elements: SceneElement[]): Project {
  return { id: 'sounds', name: 'Sounds', size: [200, 300], soundEffects: { enabled: true, volume: 0.2 }, scenes: [{ caption: '', duration: 2000, elements }] };
}

test('existing projects and disabled effects stay silent', () => {
  const p = project([rect()]);
  delete p.soundEffects;
  assert.deepEqual(soundEvents(p), []);
  p.soundEffects = { enabled: false, volume: 1 };
  assert.deepEqual(soundEvents(p), []);
});

test('auto uses effective timings and follows a retimed entrance', () => {
  const p = project([rect()]);
  const first = soundEvents(p);
  assert.equal(first[0].kind, 'pencil');
  assert.equal(first[0].start, 0);
  assert.equal(first[0].volume, 0.2);
  p.scenes[0].elements = shiftTiming(p.scenes[0], [0], 500);
  assert.equal(soundEvents(p)[0].start, 500);
});

test('auto maps one-off motions and leaves loops and fades silent', () => {
  for (const [entrance, kind] of [['draw', 'pencil'], ['grow', 'pop'], ['pop', 'pop'], ['slide', 'whoosh'], ['fade', undefined], ['none', undefined]] as const) {
    const p = project([rect({ animation: { ...DEFAULT_ANIMATION, entrance, motion: 'spin' } })]);
    assert.equal(soundEvents(p)[0]?.kind, kind);
    assert.equal(soundEvents(p).length, kind ? 1 : 0);
  }
  const p = project([rect({ animation: { ...DEFAULT_ANIMATION, entrance: 'none', move: { start: 200, duration: 500, by: [20, 0] }, emphasis: { kind: 'jump', start: 800, duration: 100 }, exit: 'shrink', exitStart: 1500, exitDuration: 100 } })]);
  assert.deepEqual(soundEvents(p).map(e => [e.kind, e.start]), [['whoosh', 200], ['boop', 800], ['swoosh', 1500]]);
});

test('shape selection overrides auto and combines gains; off and zero gain suppress events', () => {
  const p = project([rect({ sound: { choice: 'boop', volume: 0.5 }, animation: { ...DEFAULT_ANIMATION, entrance: 'fade' } })]);
  assert.equal(soundEvents(p)[0].kind, 'boop');
  assert.equal(soundEvents(p)[0].volume, 0.1);
  p.scenes[0].elements[0].sound = { choice: 'off', volume: 1 };
  assert.deepEqual(soundEvents(p), []);
  p.scenes[0].elements[0].sound = { choice: 'auto', volume: 0 };
  assert.deepEqual(soundEvents(p), []);
});

test('same-time identical effects coalesce with maximum gain and duration', () => {
  const p = project([rect({ animation: DEFAULT_ANIMATION, sound: { choice: 'pop', volume: 0.5 } }), rect({ animation: DEFAULT_ANIMATION })]);
  p.scenes[0].elements[1].sound = { choice: 'pop', volume: 1 };
  const events = soundEvents(p);
  assert.equal(events.length, 1);
  assert.equal(events[0].volume, 0.2);
});

test('scene boundaries trim sounds and inherited drawings never replay', () => {
  const p = project([rect({ animation: { ...DEFAULT_ANIMATION, start: 1950, entrance: 'pop' } })]);
  p.scenes.push({ caption: '', inherit: true, duration: 1000, elements: [rect({ animation: { ...DEFAULT_ANIMATION, start: 100, entrance: 'slide' } })] });
  assert.deepEqual(soundEvents(p).map(e => [e.kind, e.start, e.duration]), [['pop', 1950, 50], ['whoosh', 2100, 320]]);
});

test('components emit only their outer animation sound', () => {
  const p = project([{ type: 'group', id: 'g', componentId: 'g', name: 'Group', size: [100, 100], x: 0, y: 0, scale: 1, rotation: 0, animation: { ...DEFAULT_ANIMATION, entrance: 'pop' }, elements: [rect({ animation: { ...DEFAULT_ANIMATION, entrance: 'slide', start: 100 } }) as never] }]);
  assert.deepEqual(soundEvents(p).map(e => e.kind), ['pop']);
});

test('explicit pencil stops when a short draw finishes', () => {
  const p = project([rect({ sound: { choice: 'pencil', volume: 1 }, animation: { ...DEFAULT_ANIMATION, duration: 100 } })]);
  assert.equal(soundEvents(p)[0].duration, 100);
});

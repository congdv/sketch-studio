import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addBlankScene, applyScript, applySketch, insertScene, parseScript, parseSketch, removeScene, scriptOf } from '../src/engine/lesson.ts';
import type { Project } from '../src/engine/types.ts';

const scene = (over: object = {}) => ({ title: 'Intro', caption: 'Hello', narration: 'Hi there', duration: 8, ...over });
const timing = { entrance: 'draw', start: 0, duration: 1, motion: 'none' };
const label = { type: 'text', x: 100, y: 100, text: 'DNS', size: 40, weight: 700, color: 'ink' };
const sketch = (n: number) => ({ scenes: Array.from({ length: n }, () => ({ elements: [{ shape: label, ...timing }] })) });
const poppy = { id: 'poppy-id', name: 'Poppy', size: [200, 200] as [number, number],
  elements: [{ type: 'ellipse' as const, cx: 100, cy: 100, w: 80, h: 80 }] };

test('parseScript keeps text and clamps scene length in seconds', () => {
  const s = parseScript({ name: 'How DNS works', scenes: [scene(), scene({ duration: 0.5 }), scene({ duration: 999 })] });
  assert.equal(s.name, 'How DNS works');
  assert.deepEqual(s.scenes.map(x => x.duration), [8, 3, 60]);
  assert.equal(s.scenes[0].narration, 'Hi there');
});

test('parseScript rejects empty, oversized, and malformed scripts', () => {
  assert.throws(() => parseScript({ name: 'x', scenes: [] }), /scene/);
  assert.throws(() => parseScript({ name: 'x', scenes: Array.from({ length: 13 }, () => scene()) }), /scene/);
  assert.throws(() => parseScript({ name: 'x', scenes: [scene({ narration: 5 })] }));
  assert.throws(() => parseScript(null));
});

const rect = { type: 'rect' as const, x: 0, y: 0, w: 10, h: 10 };
const project = (): Project => ({ id: 'p', name: 'DNS', size: [744, 860], scenes: [
  { title: 'Old', caption: 'c1', narration: 'n1', duration: 5000, inherit: true, elements: [rect] },
  { caption: 'c2', hold: 1800, elements: [] },
] });

test('scriptOf reads the open project as a script in seconds', () => {
  const s = scriptOf(project());
  assert.equal(s.name, 'DNS');
  assert.deepEqual(s.scenes[0], { title: 'Old', caption: 'c1', narration: 'n1', duration: 5 });
  assert.equal(s.scenes[1].title, 'Scene 2');
  assert.ok(s.scenes[1].duration >= 1);
});

test('applyScript rewrites scene words and keeps each scene\'s drawings and settings', () => {
  const next = applyScript(project(), parseScript({ name: 'ignored', scenes: [scene({ title: 'A', duration: 9 }), scene({ title: 'B' }), scene({ title: 'C' })] }));
  assert.equal(next.name, 'DNS', 'project name stays');
  assert.deepEqual(next.scenes.map(s => s.title), ['A', 'B', 'C']);
  assert.equal(next.scenes[0].duration, 9000);
  assert.equal(next.scenes[0].inherit, true);
  assert.deepEqual(next.scenes[0].elements, [rect]);
  assert.deepEqual(next.scenes[2].elements, []);
  assert.equal(applyScript(project(), parseScript({ name: 'x', scenes: [scene()] })).scenes.length, 1);
});

test('parseSketch keeps one drawing list per script scene', () => {
  const script = parseScript({ name: 'DNS', scenes: [scene(), scene()] });
  const drawings = parseSketch(script, sketch(2));
  assert.equal(drawings.length, 2);
  assert.equal(drawings[1][0].type, 'text');
  assert.throws(() => parseSketch(script, sketch(1)), /2 scenes/);
  assert.throws(() => parseSketch(script, { scenes: [{ elements: [{ shape: { type: 'script' }, ...timing }] }, { elements: [] }] }));
});

test('applySketch replaces drawings and leaves the words alone', () => {
  const next = applySketch(project(), [[rect, rect], []]);
  assert.deepEqual(next.scenes.map(s => s.elements.length), [2, 0]);
  assert.equal(next.scenes[0].narration, 'n1');
  assert.throws(() => applySketch(project(), [[]]), /scenes/);
});

test('parseSketch turns agent timing in seconds into element animation', () => {
  const script = parseScript({ name: 'DNS', scenes: [scene({ duration: 10 })] });
  const [elements] = parseSketch(script, { scenes: [{ elements: [
    { shape: label, entrance: 'fade', start: 2.5, duration: 1.2, motion: 'pulse' },
    { shape: label, entrance: 'grow', start: 99, duration: 50, motion: 'none' },
  ] }] });
  const [a, b] = elements.map((e) => e.animation!);
  assert.deepEqual([a.entrance, a.start, a.duration, a.motion], ['fade', 2500, 1200, 'pulse']);
  assert.ok(a.amount > 0 && a.period > 0);
  assert.ok(b.start + b.duration <= 10000, 'timing stays inside the scene');
});

test('parseSketch places library components by name', () => {
  const script = parseScript({ name: 'Flowers', scenes: [scene()] });
  const [[el]] = parseSketch(script, { scenes: [{ elements: [
    { shape: { type: 'component', name: 'poppy', x: 300, y: 200, scale: 1.5 }, ...timing },
  ] }] }, [poppy]);
  assert.equal(el.type, 'group');
  if (el.type !== 'group') { return; }
  assert.equal(el.componentId, 'poppy-id');
  assert.deepEqual([el.x, el.y, el.scale], [300, 200, 1.5]);
  assert.throws(() => parseSketch(script, { scenes: [{ elements: [
    { shape: { type: 'component', name: 'Tulip', x: 0, y: 0, scale: 1 }, ...timing }] }] }, [poppy]), /Tulip/);
});

const three = (): Project => ({ id: 'p', name: 'P', size: [744, 860], paper: 'plain', scenes: ['A', 'B', 'C'].map((t) => ({ title: t, caption: t, elements: [] })) });

test('insertScene puts a new scene at the start, middle or end', () => {
  const words = scene({ title: 'New', duration: 9.5 });
  assert.deepEqual(insertScene(three(), 0, words).scenes.map((s) => s.title), ['New', 'A', 'B', 'C']);
  const mid = insertScene(three(), 2, words, [{ type: 'text', x: 1, y: 2, text: 'x' }]);
  assert.deepEqual(mid.scenes.map((s) => s.title), ['A', 'B', 'New', 'C']);
  assert.equal(mid.scenes[2].duration, 9500, 'seconds become ms');
  assert.equal(mid.scenes[2].narration, 'Hi there');
  assert.equal(mid.scenes[2].elements.length, 1);
  assert.deepEqual(mid.scenes[1], three().scenes[1], 'neighbours untouched');
  assert.deepEqual(insertScene(three(), 3, words).scenes.map((s) => s.title), ['A', 'B', 'C', 'New']);
});

test('removeScene deletes one scene but never the last one', () => {
  assert.deepEqual(removeScene(three(), 1).scenes.map((s) => s.title), ['A', 'C']);
  const one = { ...three(), scenes: [three().scenes[0]] };
  assert.throws(() => removeScene(one, 0), /last scene/i);
});

test('a scene added with + starts blank, not drawing on the previous scene', () => {
  const next = addBlankScene(three());
  const added = next.scenes[3];
  assert.equal(next.scenes.length, 4);
  assert.ok(!added.inherit, 'does not keep the last scene drawing');
  assert.deepEqual(added.elements, []);
});

test('parseSketch takes pop entrances and a one-off emphasis from the AI', () => {
  const script = parseScript({ name: 'DNS', scenes: [scene()] });
  const item = { shape: label, entrance: 'pop', start: 1, duration: 0.5, motion: 'none', emphasis: 'shake', emphasisAt: 3 };
  const [[shown]] = parseSketch(script, { scenes: [{ elements: [item] }] });
  assert.equal(shown.animation?.entrance, 'pop');
  assert.deepEqual(shown.animation?.emphasis, { kind: 'shake', start: 3000, duration: 700 });
  const [[plain]] = parseSketch(script, { scenes: [{ elements: [{ ...item, emphasis: 'none' }] }] });
  assert.equal(plain.animation?.emphasis, undefined);
});

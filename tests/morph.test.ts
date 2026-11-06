import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canMorph, morphInto, morphOutline, outline } from '../src/engine/morph.ts';
import { compileTimeline } from '../src/engine/timeline.ts';
import { moveElement } from '../src/engine/geometry.ts';
import { parseComponent } from '../src/engine/components.ts';
import type { ElementAnimation, Project, Scene, SceneElement } from '../src/engine/types.ts';

const anim = (patch: Partial<ElementAnimation> = {}): ElementAnimation =>
  ({ entrance: 'draw', start: 0, duration: 500, motion: 'none', amount: 3, period: 2000, ...patch });
const square: SceneElement = { type: 'rect', x: 0, y: 0, w: 100, h: 100, stroke: 'blue', animation: anim() };
const circle: SceneElement = { type: 'ellipse', cx: 300, cy: 50, w: 100, h: 100, stroke: 'red', animation: anim({ start: 2000 }) };

test('outlines are resampled to the same number of points', () => {
  assert.equal(outline(square).points.length, outline(circle).points.length);
  assert.equal(outline(square).closed, true);
  assert.equal(outline({ type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }).closed, false);
});

test('morph outline starts as the first shape and ends as the second', () => {
  const a = outline(square).points;
  const b = outline(circle).points;
  const near = (p: [number, number][], q: [number, number][]) => p.every(([x, y], i) => Math.hypot(x - q[i][0], y - q[i][1]) < 1e-6);
  assert.ok(near(morphOutline(square, circle, 0).points, a));
  assert.ok(near(morphOutline(square, circle, 1).points, b));
  const mid = morphOutline(square, circle, 0.5).points;
  assert.ok(mid.every(([x], i) => Math.abs(x - (a[i][0] + b[i][0]) / 2) < 1e-6));
});

test('only outline shapes can morph', () => {
  assert.ok(canMorph(square) && canMorph(circle));
  assert.ok(!canMorph({ type: 'text', x: 0, y: 0, text: 'hi' }));
  assert.ok(!canMorph({ type: 'arrow', from: [0, 0], to: [1, 1] }));
});

test('morphInto folds the second shape into the first, timed to when it appeared', () => {
  const scene: Scene = { caption: '', duration: 5000, elements: [square, circle] };
  const next = morphInto(scene, 0, 1);
  assert.equal(next.elements.length, 1);
  const m = next.elements[0].animation?.morph;
  assert.equal(m?.start, 2000);
  assert.equal(m?.to.type, 'ellipse');
  assert.ok(m && !('animation' in m.to), 'the target keeps no timing of its own');
});

test('the video draws the first shape, a tween, then the second shape', () => {
  const morphing = morphInto({ caption: '', duration: 5000, elements: [square, circle] }, 0, 1).elements;
  const p: Project = { id: 'm', name: 'M', size: [400, 200], paper: 'plain', scenes: [{ caption: '', duration: 5000, elements: morphing }] };
  const t = compileTimeline(p);
  assert.ok(t.frame(1000).includes('#2f55b8'), 'blue square before');
  assert.notEqual(t.frame(2400), t.frame(2800), 'changes during the morph');
  assert.equal(t.frame(2400), t.frame(2400), 'deterministic');
  const after = t.frame(4500);
  assert.ok(!after.includes('#2f55b8'), 'square gone after');
});

test('moving a morphing shape moves where it morphs to', () => {
  const morphing = morphInto({ caption: '', duration: 5000, elements: [square, circle] }, 0, 1).elements[0];
  const moved = moveElement(morphing, 10, 20);
  const to = moved.animation?.morph?.to;
  assert.ok(to?.type === 'ellipse' && to.cx === 310 && to.cy === 70);
});

test('saved files keep a valid morph and reject a text target', () => {
  const morphing = morphInto({ caption: '', duration: 5000, elements: [square, circle] }, 0, 1).elements[0];
  const loaded = parseComponent({ id: 'x', name: 'X', size: [400, 400], elements: [morphing] }).elements[0];
  assert.equal(loaded.animation?.morph?.to.type, 'ellipse');
  const bad = { ...morphing, animation: { ...morphing.animation!, morph: { start: 0, duration: 500, to: { type: 'text', x: 0, y: 0, text: 'no' } } } };
  assert.throws(() => parseComponent({ id: 'x', name: 'X', size: [400, 400], elements: [bad] }));
});

test('check flags a morph target off the page', async () => {
  const { projectIssues } = await import('../src/engine/check.ts');
  const far: SceneElement = { ...circle, cx: 900 } as SceneElement;
  const elements = morphInto({ caption: '', duration: 5000, elements: [square, far] }, 0, 1).elements;
  const issues = projectIssues({ id: 'm', name: 'M', size: [400, 200], paper: 'plain', scenes: [{ caption: '', duration: 5000, elements }] }, []);
  assert.ok(issues.some((i) => i.shape === 1 && /off the page/.test(i.message)));
});

test('splitMorph puts the target back as its own shape, appearing when the morph began', async () => {
  const { splitMorph } = await import('../src/engine/morph.ts');
  const folded = morphInto({ caption: '', duration: 5000, elements: [square, circle] }, 0, 1);
  const split = splitMorph(folded, 0);
  assert.equal(split.elements.length, 2);
  assert.equal(split.elements[0].animation?.morph, undefined);
  assert.equal(split.elements[1].type, 'ellipse');
  assert.equal(split.elements[1].animation?.start, 2000);
});

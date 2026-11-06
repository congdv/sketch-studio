import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileTimeline } from '../src/engine/timeline.ts';
import { parseAnimation } from '../src/engine/animation.ts';
import type { ElementAnimation, Project, SceneElement } from '../src/engine/types.ts';

const anim = (patch: Partial<ElementAnimation> = {}): ElementAnimation =>
  ({ entrance: 'draw', start: 0, duration: 1000, motion: 'none', amount: 3, period: 2000, ...patch });
const rect = (animation: ElementAnimation): SceneElement => ({ type: 'rect', x: 10, y: 10, w: 40, h: 40, stroke: 'ink', animation });
const project = (elements: SceneElement[], duration = 4000): Project =>
  ({ id: 'a', name: 'A', size: [200, 200], paper: 'plain', scenes: [{ duration, caption: '', elements }] });

// Every "scale(n)" in a frame, as numbers.
const scales = (svg: string) => [...svg.matchAll(/scale\(([\d.]+)\)/g)].map((m) => Number(m[1]));
// Dash offset relative to dash length of each traced stroke: 0 = fully drawn, 1 = gone.
const undrawn = (svg: string) => [...svg.matchAll(/stroke-dasharray="([\d.]+)" stroke-dashoffset="([\d.-]+)"/g)]
  .map((m) => Number(m[2]) / Number(m[1]));

test('pop grows past full size, then settles at 1', () => {
  const t = compileTimeline(project([rect(anim({ entrance: 'pop' }))]));
  assert.ok(Math.max(...scales(t.frame(700))) > 1.05, 'overshoots mid-way');
  assert.ok(scales(t.frame(1500)).every((s) => Math.abs(s - 1) < 1e-9), 'settles after');
  assert.ok(t.frame(0).includes('opacity="0"'), 'hidden before it starts');
});

test('erase un-draws the lines from full to nothing', () => {
  const t = compileTimeline(project([rect(anim({ exit: 'erase', exitStart: 2000, exitDuration: 1000 }))]));
  assert.ok(undrawn(t.frame(1500)).every((u) => u < 1e-9), 'fully drawn before the exit');
  assert.ok(undrawn(t.frame(2500)).every((u) => Math.abs(u - 0.5) < 1e-6), 'half erased');
  assert.ok(undrawn(t.frame(3500)).every((u) => Math.abs(u - 1) < 1e-6), 'gone');
});

test('erase also clears a component whose parts have their own timing', () => {
  const group: SceneElement = { type: 'group', id: 'c', name: 'C', size: [100, 100], x: 0, y: 0, scale: 1, rotation: 0,
    elements: [{ type: 'line', x1: 0, y1: 0, x2: 50, y2: 50, stroke: 'ink', animation: anim({ start: 0, duration: 200 }) }],
    animation: anim({ exit: 'erase', exitStart: 2000, exitDuration: 1000 }) };
  const t = compileTimeline(project([group]));
  assert.ok(undrawn(t.frame(3500)).every((u) => Math.abs(u - 1) < 1e-6));
});

test('pop and erase are valid in saved files', () => {
  assert.equal(parseAnimation(anim({ entrance: 'pop' }))?.entrance, 'pop');
  assert.equal(parseAnimation(anim({ exit: 'erase', exitStart: 100, exitDuration: 100 }))?.exit, 'erase');
});

test('shake jiggles only inside its window', () => {
  const t = compileTimeline(project([rect(anim({ emphasis: { kind: 'shake', start: 2000, duration: 600 } }))]));
  const still = t.frame(1500);
  assert.ok([2030, 2100, 2170].some((ms) => t.frame(ms) !== still), 'moves during');
  assert.equal(t.frame(3000), still, 'back in place after');
  assert.equal(t.frame(2100), t.frame(2100), 'same frame every time');
});

test('every emphasis kind is valid in saved files; unknown ones are not', () => {
  for (const kind of ['shake', 'wiggle', 'jump', 'zoom'] as const) {
    assert.equal(parseAnimation(anim({ emphasis: { kind, start: 0, duration: 500 } }))?.emphasis?.kind, kind);
  }
  assert.throws(() => parseAnimation(anim({ emphasis: { kind: 'explode' as 'shake', start: 0, duration: 500 } })));
  assert.throws(() => parseAnimation(anim({ emphasis: { kind: 'shake', start: -1, duration: 500 } })));
});

test('offsetAnimation and animationEnd cover exit and emphasis', async () => {
  const { offsetAnimation, animationEnd } = await import('../src/engine/animation.ts');
  const a = anim({ start: 1000, exit: 'fade', exitStart: 3000, exitDuration: 500, emphasis: { kind: 'shake', start: 5000, duration: 600 } });
  const moved = offsetAnimation(a, 2000);
  assert.deepEqual([moved.start, moved.exitStart, moved.emphasis?.start], [3000, 5000, 7000]);
  assert.equal(animationEnd(a), 5600);
});

test('shift, paste and fit keep the emphasis with its shape', async () => {
  const { shiftTiming, fitScene } = await import('../src/engine/timeline.ts');
  const { pasteElements } = await import('../src/engine/clipboard.ts');
  const scene = { caption: '', duration: 20000, elements: [rect(anim({ start: 1000, emphasis: { kind: 'jump', start: 4000, duration: 500 } }))] };
  assert.equal(shiftTiming(scene, [0], 1000)[0].animation?.emphasis?.start, 5000);
  assert.equal(fitScene(scene).duration, 5000, 'scene lasts until the emphasis ends, plus a pause');
  const pasted = pasteElements({ caption: '', duration: 20000, elements: [] }, scene.elements, { offset: 0, intoComponent: false });
  assert.equal(pasted.scene.elements[0].animation?.emphasis?.start, 3000, 'same gap after the pasted start');
});

test('check flags an emphasis that runs past the scene end', async () => {
  const { projectIssues } = await import('../src/engine/check.ts');
  const issues = projectIssues(project([rect(anim({ emphasis: { kind: 'zoom', start: 3800, duration: 600 } }))]), []);
  assert.ok(issues.some((i) => i.shape === 1 && /after the scene ends/.test(i.message)));
});

test('circle and underline marks sit around the shape and draw in after it', async () => {
  const { highlightFor, HighlightKind } = await import('../src/engine/highlight.ts');
  const scene = { caption: '', duration: 5000, elements: [rect(anim({ start: 500, duration: 1000 }))] };
  const circle = highlightFor(scene, 0, HighlightKind.Circle);
  assert.equal(circle.type, 'ellipse');
  if (circle.type === 'ellipse') {
    assert.deepEqual([circle.cx, circle.cy], [30, 30]);
    assert.ok(circle.w > 40 && circle.h > 40, 'bigger than the shape');
  }
  assert.equal(circle.animation?.start, 1500, 'right after the shape is drawn');
  const line = highlightFor(scene, 0, HighlightKind.Underline);
  assert.equal(line.type, 'path');
  if (line.type === 'path') { assert.ok(line.points.every(([, y]) => y > 50), 'below the shape'); }
});

test('move glides the shape by its offset inside its window, then stays there', () => {
  const t = compileTimeline(project([rect(anim({ move: { by: [100, -40], start: 1000, duration: 1000 } }))]));
  assert.ok(!t.frame(900).includes('translate(100 -40)'), 'not moved yet');
  assert.ok(t.frame(1500).includes('translate(50 -20)'), 'half way at the midpoint');
  assert.ok(t.frame(3000).includes('translate(100 -40)'), 'stays at the end');
});

test('move is valid in files, shifts with the shape and counts toward its end', async () => {
  const { offsetAnimation, animationEnd } = await import('../src/engine/animation.ts');
  const a = anim({ move: { by: [10, 20], start: 2000, duration: 800 } });
  assert.deepEqual(parseAnimation(a)?.move?.by, [10, 20]);
  assert.throws(() => parseAnimation(anim({ move: { by: [Infinity, 0], start: 0, duration: 800 } })));
  assert.equal(offsetAnimation(a, 500).move?.start, 2500);
  assert.equal(animationEnd(a), 2800);
});

test('check flags a shape that moves off the page', async () => {
  const { projectIssues } = await import('../src/engine/check.ts');
  const issues = projectIssues(project([rect(anim({ move: { by: [300, 0], start: 1000, duration: 500 } }))]), []);
  assert.ok(issues.some((i) => i.shape === 1 && /off the page/.test(i.message)));
});

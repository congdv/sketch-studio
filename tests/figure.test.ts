import { test } from 'node:test';
import assert from 'node:assert/strict';
import { figureBounds, figurePose, figureSkeleton, parseFigure, FIGURE_POSES } from '../src/engine/figure.ts';
import { compileTimeline } from '../src/engine/timeline.ts';
import { bounds, moveElement } from '../src/engine/geometry.ts';
import { exportProject } from '../server/media/validate.ts';
import type { FigureEl, Project } from '../src/engine/types.ts';

const figure = (patch: Partial<FigureEl> = {}): FigureEl =>
  ({ type: 'figure', x: 200, y: 300, height: 160, stroke: 'ink', actions: [], ...patch });

test('a standing figure has its feet on (x, y) and is `height` tall', () => {
  const b = figureBounds(figure());
  assert.ok(Math.abs(b.y + b.h - 300) < 2, 'feet on the ground line');
  assert.ok(Math.abs(b.h - 160) < 10, 'about as tall as asked');
  assert.ok(b.x < 200 && b.x + b.w > 200, 'centred on x');
  assert.deepEqual(bounds(figure()), b);
});

test('poses change the skeleton only while their action plays', () => {
  const f = figure({ actions: [{ pose: 'wave', start: 1000, duration: 2000 }] });
  const rest = JSON.stringify(figureSkeleton(f, 0));
  assert.notEqual(JSON.stringify(figureSkeleton(f, 2000)), rest, 'waving');
  assert.equal(JSON.stringify(figureSkeleton(f, 5000)), rest, 'back to standing');
  assert.equal(figurePose(f, 2000), 'wave');
  assert.equal(figurePose(f, 5000), 'stand');
});

test('every pose draws a different skeleton from standing', () => {
  for (const pose of FIGURE_POSES.filter((p) => p !== 'stand')) {
    const f = figure({ actions: [{ pose, start: 0, duration: 4000 }] });
    const rest = JSON.stringify(figureSkeleton(figure(), 0));
    assert.ok([600, 1100, 1700].some((t) => JSON.stringify(figureSkeleton(f, t)) !== rest), pose);
  }
});

test('facing left mirrors the pose around x', () => {
  const right = figureSkeleton(figure({ actions: [{ pose: 'point', start: 0, duration: 4000 }] }), 2000);
  const left = figureSkeleton(figure({ facing: 'left', actions: [{ pose: 'point', start: 0, duration: 4000 }] }), 2000);
  assert.ok(Math.abs((right.limbs[0][2][0] - 200) + (left.limbs[0][2][0] - 200)) < 1e-6);
});

test('moving a figure moves its feet', () => {
  const moved = moveElement(figure(), 10, -5);
  assert.ok(moved.type === 'figure' && moved.x === 210 && moved.y === 295);
});

test('figures render in the video and load from files; bad poses do not', () => {
  const f = figure({ actions: [{ pose: 'walk', start: 0, duration: 2000 }] });
  const p: Project = { id: 'f', name: 'F', size: [400, 400], paper: 'plain', scenes: [{ caption: '', duration: 3000, elements: [f] }] };
  const t = compileTimeline(p);
  assert.notEqual(t.frame(300), t.frame(700), 'walks');
  assert.equal(t.frame(700), t.frame(700), 'deterministic');
  assert.equal(exportProject(p).scenes[0].elements[0].type, 'figure');
  assert.throws(() => parseFigure({ ...f, actions: [{ pose: 'moonwalk', start: 0, duration: 100 }] }));
  assert.throws(() => parseFigure({ ...f, height: -3 }));
});

test('shift, paste, fit and check carry the figure actions with it', async () => {
  const { shiftTiming, fitScene } = await import('../src/engine/timeline.ts');
  const { pasteElements } = await import('../src/engine/clipboard.ts');
  const { projectIssues } = await import('../src/engine/check.ts');
  const anim = { entrance: 'draw' as const, start: 1000, duration: 500, motion: 'none' as const, amount: 3, period: 2000 };
  const f = figure({ animation: anim, actions: [{ pose: 'wave', start: 2000, duration: 2000 }] });
  const scene = { caption: '', duration: 20000, elements: [f] };
  const shifted = shiftTiming(scene, [0], 1000)[0];
  assert.equal(shifted.type === 'figure' && shifted.actions[0].start, 3000);
  assert.equal(fitScene(scene).duration, 4500);
  const pasted = pasteElements({ caption: '', duration: 20000, elements: [] }, [f], { offset: 0, intoComponent: false }).scene.elements[0];
  assert.equal(pasted.type === 'figure' && pasted.actions[0].start, 1000, 'same gap after the pasted start');
  const late = projectIssues({ id: 'f', name: 'F', size: [400, 400], paper: 'plain', scenes: [{ caption: '', duration: 3000, elements: [f] }] }, []);
  assert.ok(late.some((i) => i.shape === 1 && /after the scene ends/.test(i.message)));
});

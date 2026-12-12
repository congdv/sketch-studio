import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraAt, parseCamera } from '../src/engine/camera.ts';
import { compileTimeline } from '../src/engine/timeline.ts';
import { exportProject } from '../server/media/validate.ts';
import type { Project } from '../src/engine/types.ts';

const SIZE: [number, number] = [400, 800];

test('no camera keys: the whole page, unzoomed', () => {
  assert.deepEqual(cameraAt(undefined, 500, SIZE), { x: 200, y: 400, zoom: 1 });
});

test('camera holds its first view, eases between keys, then holds the last', () => {
  const keys = [{ at: 1000, x: 200, y: 400, zoom: 1 }, { at: 3000, x: 100, y: 200, zoom: 2 }];
  assert.deepEqual(cameraAt(keys, 0, SIZE), { x: 200, y: 400, zoom: 1 });
  const mid = cameraAt(keys, 2000, SIZE);
  assert.ok(Math.abs(mid.zoom - 1.5) < 1e-9 && Math.abs(mid.x - 150) < 1e-9, 'half way at the midpoint');
  assert.deepEqual(cameraAt(keys, 9000, SIZE), { x: 100, y: 200, zoom: 2 });
});

test('camera never shows past the page edge', () => {
  // Zoom 2 shows 200×400; its centre must stay within 100..300 and 200..600.
  assert.deepEqual(cameraAt([{ at: 0, x: 0, y: 800, zoom: 2 }], 0, SIZE), { x: 100, y: 600, zoom: 2 });
});

test('the camera zooms the drawing but not the caption', () => {
  const p: Project = { id: 'c', name: 'C', size: SIZE, paper: 'plain', scenes: [{ duration: 2000, caption: 'Hello',
    camera: [{ at: 0, x: 100, y: 200, zoom: 2 }], elements: [{ type: 'rect', x: 10, y: 10, w: 20, h: 20 }] }] };
  const svg = compileTimeline(p).frame(1000);
  const cam = svg.indexOf('scale(2)');
  assert.ok(cam > 0, 'drawing layer is scaled');
  assert.ok(svg.lastIndexOf('Hello') > svg.indexOf('</g>', cam), 'caption is drawn outside the camera group');
});

test('bad camera keys are rejected; good ones load', () => {
  assert.equal(parseCamera([{ at: 0, x: 1, y: 2, zoom: 1.5 }])?.length, 1);
  assert.throws(() => parseCamera([{ at: 0, x: 1, y: 2, zoom: 0.5 }]), /zoom/i);
  assert.throws(() => parseCamera([{ at: -1, x: 1, y: 2, zoom: 1 }]));
  assert.throws(() => parseCamera('wide'));
  const p = { id: 'c', name: 'C', size: SIZE, scenes: [{ caption: '', duration: 2000, elements: [], camera: [{ at: 0, x: 1, y: 1, zoom: 9 }] }] };
  assert.throws(() => exportProject(p));
});

test('adding views: whole page then a zoom, then copies of the last view later on', async () => {
  const { addCameraKey, fitCameraKey } = await import('../src/engine/camera.ts');
  const first = addCameraKey(undefined, 5000, SIZE);
  assert.deepEqual(first, [{ at: 0, x: 200, y: 400, zoom: 1 }, { at: 2000, x: 200, y: 400, zoom: 2 }]);
  const third = addCameraKey(first, 3000, SIZE)[2];
  assert.deepEqual(third, { at: 3000, x: 200, y: 400, zoom: 2 }, 'never after the scene ends');
  assert.deepEqual(fitCameraKey({ at: 0, x: -50, y: 400, zoom: 2 }, SIZE), { at: 0, x: 100, y: 400, zoom: 2 });
});

test('a zooming scene is covered around the page, so nothing spills into the letterbox', () => {
  const p: Project = { id: 'c', name: 'C', size: SIZE, paper: 'plain', scenes: [
    { duration: 1000, caption: '', camera: [{ at: 0, x: 100, y: 200, zoom: 2 }], elements: [] },
    { duration: 1000, caption: '', elements: [] }] };
  const t = compileTimeline(p);
  assert.ok(t.frame(500).includes('fill-rule="evenodd"'), 'paper surrounds a camera scene');
  assert.ok(!t.frame(1500).includes('fill-rule="evenodd"'), 'scenes without a camera draw as before');
});

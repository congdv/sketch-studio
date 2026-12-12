import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { MAX_ZOOM } from '../src/engine/camera.ts';
import { DEFAULT_ANIMATION } from '../src/engine/timeline.ts';
import type { CameraKey, ElementAnimation, Project, SceneElement } from '../src/engine/types.ts';

// resvg panics, and takes Node down with it, when a see-through layer falls too far
// outside the canvas. So every render here runs in a child process.

type Size = [number, number];
interface Shot { project: Project; time: number; pixel: [number, number] }

const PAGE: Size = [1280, 720];
// A tenth of a 1080p export: resvg's limits scale with the canvas.
const CANVAS: Size = [192, 108];
const PAPER = [248, 245, 234];

const CHILD = `
import { text } from 'node:stream/consumers';
import { compileTimeline } from './src/engine/timeline.ts';
import { renderPixels } from './server/media/render.ts';
const { shots, size: [w, h] } = JSON.parse(await text(process.stdin));
const colors = [];
for (const { project, time, pixel: [x, y] } of shots) {
  const pixels = await renderPixels(compileTimeline(project).frame(time, w, h));
  colors.push([...pixels.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)]);
}
console.log(JSON.stringify(colors));
`;

const THUMBNAIL_CHILD = `
import { text } from 'node:stream/consumers';
import { thumbnailSvg } from './src/engine/thumbnail.ts';
import { measureText, renderPng } from './server/media/render.ts';
const project = JSON.parse(await text(process.stdin));
await renderPng(thumbnailSvg(project, { scene: 0, at: 1500, title: 'Title' }, measureText));
`;

function runChild(code: string, input: unknown): string {
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', code], { input: JSON.stringify(input), encoding: 'utf8' });
  assert.equal(child.status, 0, `renderer died: ${child.stderr.slice(0, 300)}`);
  return child.stdout;
}

// The colour at each shot's pixel. Fails if any frame kills the renderer.
function renderShots(shots: Shot[], size: Size = CANVAS): number[][] {
  return JSON.parse(runChild(CHILD, { shots, size }));
}

const enter = (entrance: ElementAnimation['entrance'], start = 1000): ElementAnimation => ({ ...DEFAULT_ANIMATION, entrance, start });
const shown = enter('none', 0);

function page(camera: CameraKey[], elements: SceneElement[], size: Size = PAGE): Project {
  return { id: 'r', name: 'R', size, paper: 'plain', scenes: [{ duration: 4000, caption: '', camera, elements }] };
}

const background: SceneElement = { type: 'group', name: 'bg', x: 0, y: 0, size: PAGE, scale: 1, rotation: 0, animation: shown,
  elements: [{ type: 'rect', x: 0, y: 0, w: PAGE[0], h: PAGE[1], fill: '#fff', fillStyle: 'solid' }] };

test('a shape waiting outside the zoomed view does not stop the render', () => {
  const question: SceneElement = { type: 'text', x: 1180, y: 330, text: '?', size: 90, animation: enter('pop') };
  const project = page([{ at: 0, x: 745.9, y: 376.2, zoom: 2.3 }], [background, question]);
  assert.equal(renderShots([{ project, time: 500, pixel: [0, 0] }]).length, 1);
});

test('a shape fading in on screen renders when the camera is zoomed to the far edge', () => {
  const box: SceneElement = { type: 'rect', x: 1000, y: 500, w: 200, h: 150, fill: '#000', fillStyle: 'solid', animation: enter('fade') };
  const project = page([{ at: 0, x: 1280, y: 720, zoom: 3 }], [background, box]);
  const [[red]] = renderShots([{ project, time: 1500, pixel: [130, 60] }]);
  assert.ok(red > 100 && red < 155, `half faded, got ${red}`);
});

test('every entrance renders at any zoom, in or far outside the view', () => {
  const entrances: ElementAnimation['entrance'][] = ['draw', 'fade', 'slide', 'pop', 'grow'];
  const spots = [[-3000, 300], [0, 0], [600, 300], [1240, 690], [4000, 300], [600, 4000]];
  const shots: Shot[] = [];
  for (const zoom of [1, 3, MAX_ZOOM]) {
    for (const [x, y] of [[0, 0], [640, 360], [1280, 720]]) {
      for (const entrance of entrances) {
        const animation = enter(entrance);
        const elements = spots.flatMap(([sx, sy]): SceneElement[] => [
          { type: 'rect', x: sx, y: sy, w: 40, h: 30, fill: '#f00', fillStyle: 'solid', animation },
          { type: 'text', x: sx, y: sy, text: 'Hi', size: 30, animation },
          { type: 'group', name: 'g', x: sx, y: sy, size: [80, 80], scale: 1, rotation: 30, animation, elements: [
            { type: 'ellipse', cx: 20, cy: 20, w: 30, h: 30, fill: '#0f0', fillStyle: 'solid' },
            { type: 'text', x: 5, y: 60, text: 'Yo', size: 20, animation: enter('fade', 200) }] }]);
        const project = page([{ at: 0, x, y, zoom }], [background, ...elements]);
        shots.push(...[500, 1500, 3000].map((time): Shot => ({ project, time, pixel: [0, 0] })));
      }
    }
  }
  assert.equal(renderShots(shots).length, shots.length);
});

test('a part fading inside a fading group keeps its exact blend, even with a wide group behind it', () => {
  const group: SceneElement = { type: 'group', name: 'g', x: 0, y: 0, size: PAGE, scale: 1, rotation: 0, animation: enter('fade'), elements: [
    { type: 'rect', x: 0, y: 0, w: PAGE[0], h: PAGE[1], fill: '#f00', fillStyle: 'solid' },
    { type: 'rect', x: 1000, y: 500, w: 200, h: 150, fill: '#00f', fillStyle: 'solid', animation: enter('fade', 0) }] };
  const project = page([{ at: 0, x: 1280, y: 720, zoom: 4 }], [group]);
  // Half way: blue half over red, then the whole group half over paper.
  const [[red, green, blue]] = renderShots([{ project, time: 1500, pixel: [100, 40] }]);
  assert.ok(Math.abs(red - 188) < 4 && Math.abs(green - 122) < 4 && Math.abs(blue - 181) < 4, `got ${red},${green},${blue}`);
});

test('shapes much smaller than their bounds do not stop the render', () => {
  const figure: SceneElement = { type: 'figure', x: 800, y: 700, height: 600, actions: [], animation: enter('fade') };
  const thin: SceneElement = { type: 'text', x: -700, y: 300, text: 'i'.repeat(20), size: 60, animation: enter('fade') };
  const shots = Array.from({ length: 40 }, (_, i): Shot => ({
    project: page([{ at: 0, x: i * 32, y: 400, zoom: MAX_ZOOM }], [figure, thin]), time: 1500, pixel: [0, 0] }));
  assert.equal(renderShots(shots).length, shots.length);
});

test('zoomed drawings never spill into the letterbox', () => {
  const size: Size = [744, 860];
  const red: SceneElement = { type: 'rect', x: 0, y: 0, w: 744, h: 860, fill: '#f00', fillStyle: 'solid', animation: shown };
  const project = page([{ at: 0, x: 372, y: 430, zoom: 2 }], [red], size);
  const [letterbox, inside] = renderShots([{ project, time: 500, pixel: [54, 8] }, { project, time: 500, pixel: [54, 96] }], [108, 192]);
  assert.deepEqual(letterbox, PAPER);
  assert.deepEqual(inside, [255, 0, 0]);
});

test('a thumbnail of a zoomed scene renders while a shape fades in', () => {
  const box: SceneElement = { type: 'rect', x: 1000, y: 500, w: 100, h: 100, fill: '#f00', fillStyle: 'solid', animation: enter('fade') };
  for (const zoom of [1, 3, MAX_ZOOM]) {
    runChild(THUMBNAIL_CHILD, page([{ at: 0, x: 1280, y: 720, zoom }], [background, box]));
  }
});

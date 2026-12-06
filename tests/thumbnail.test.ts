import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileTimeline, FrameText } from '../src/engine/timeline.ts';
import { thumbnailSvg, thumbSize, titleLayout, THUMB_SIZE } from '../src/engine/thumbnail.ts';
import type { Project } from '../src/engine/types.ts';
import { PALETTE } from '../src/engine/palette.ts';

// Half a font size per character, like a rough Gaegu estimate.
const measure = (text: string, size: number) => text.length * size * 0.5;

const project: Project = {
  id: 'p', name: 'Test', size: [744, 860], scenes: [{
    id: 's', title: 'One', caption: 'CAPTION TEXT', duration: 2000,
    elements: [{ id: 'r', type: 'rect', x: 100, y: 100, w: 200, h: 100 }],
  }],
} as Project;

test('frame can leave out caption and CC', () => {
  const timeline = compileTimeline(project);
  assert.ok(timeline.frame(1000).includes('CAPTION TEXT'));
  assert.ok(!timeline.frame(1000, 744, 860, FrameText.None).includes('CAPTION TEXT'));
});

test('title fits the thumbnail width', () => {
  const layout = titleLayout('How Does a Tiny Seed Grow Into a Tall Tree?', measure);
  const widest = Math.max(...layout.lines.map((l) => measure(l, layout.font)));
  assert.ok(widest <= THUMB_SIZE[0] - 2 * layout.margin);
  assert.ok(layout.lines.length > 1);
});

test('a bar forces a line break', () => {
  const layout = titleLayout('Why Two|Languages?', measure);
  assert.deepEqual(layout.lines, ['Why Two', 'Languages?']);
});

test('thumbnail is portrait with title and drawing, no caption', () => {
  const svg = thumbnailSvg(project, { scene: 0, at: 1000, title: 'Big Title' }, measure);
  assert.ok(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${THUMB_SIZE[0]}" height="${THUMB_SIZE[1]}"`));
  assert.ok(svg.includes('>Big Title</text>'));
  assert.ok(svg.includes('<path'));
  assert.ok(!svg.includes('CAPTION TEXT'));
});

test('title text is escaped', () => {
  const svg = thumbnailSvg(project, { scene: 0, at: 1000, title: 'A & B <C>' }, measure);
  assert.ok(svg.includes('A &amp; B &lt;C&gt;'));
});

test('title starts inside the 4:5 centre crop', () => {
  const svg = thumbnailSvg(project, { scene: 0, at: 1000, title: 'Big Title' }, measure);
  const y = Number(svg.match(/<text x="[\d.]+" y="(\d+)"/)![1]);
  const cropTop = (THUMB_SIZE[1] - THUMB_SIZE[0] * 5 / 4) / 2;
  assert.ok(y - layoutFont(svg) * 0.85 >= cropTop);
});

test('a title of only bars is rejected', () => {
  assert.throws(() => titleLayout('|', measure));
});

function layoutFont(svg: string): number {
  return Number(svg.match(/font-size="(\d+)"/)![1]);
}

test('title is centred', () => {
  const svg = thumbnailSvg(project, { scene: 0, at: 1000, title: 'Big Title' }, measure);
  const font = layoutFont(svg);
  const x = Number(svg.match(/<text x="([\d.]+)"/)![1]);
  assert.ok(Math.abs(x + measure('Big Title', font) / 2 - THUMB_SIZE[0] / 2) <= 1);
});

test('red underline and border are rough.js strokes', () => {
  const svg = thumbnailSvg(project, { scene: 0, at: 1000, title: 'Big Title' }, measure);
  assert.ok(svg.includes(`stroke="${PALETTE.red}"`));
  // The drawing box starts at x 60, so the border's rough path starts near x 50.
  assert.ok(/d="M(4[5-9]|5[0-5])\.\d+ /.test(svg));
});

test('focus crops the drawing to a region of the page', () => {
  const whole = thumbnailSvg(project, { scene: 0, at: 1000, title: 'T' }, measure);
  const svg = thumbnailSvg(project, { scene: 0, at: 1000, title: 'T', focus: { x: 100, y: 100, w: 200, h: 100 } }, measure);
  assert.notEqual(svg, whole);
  assert.ok(svg.includes('<clipPath id="thumb-focus">'));
  // The 200 px wide region fills the drawing width.
  const scale = Number(svg.match(/scale\(([\d.]+)\) translate\(-100,-100\)/)![1]);
  assert.ok(Math.abs(200 * scale - (THUMB_SIZE[0] - 120)) < 1);
});

const landscape = { ...project, size: [1280, 720] } as Project;

function svgSize(svg: string): [number, number] {
  const m = svg.match(/width="(\d+)" height="(\d+)"/)!;
  return [Number(m[1]), Number(m[2])];
}

test('a landscape video gets a 16:9 1280x720 thumbnail', () => {
  const svg = thumbnailSvg(landscape, { scene: 0, at: 1000, title: 'Big Title' }, measure);
  assert.deepEqual(svgSize(svg), [1280, 720]);
  assert.deepEqual(thumbSize(landscape.size), [1280, 720]);
  assert.deepEqual(thumbSize(project.size), THUMB_SIZE);
});

test('landscape thumbnail puts the title left of the drawing', () => {
  const svg = thumbnailSvg(landscape, { scene: 0, at: 1000, title: 'Imagine the Arctic in 1500' }, measure);
  const font = layoutFont(svg);
  const texts = [...svg.matchAll(/<text x="([\d.]+)" y="[\d.]+"[^>]*>([^<]+)<\/text>/g)];
  const titleRight = Math.max(...texts.map(([, x, t]) => Number(x) + measure(t, font)));
  const [drawX, drawY] = svg.match(/<g transform="translate\((\d+),(\d+)\)" clip-path/)!.slice(1).map(Number);
  assert.ok(titleRight < drawX, `title ends at ${titleRight}, drawing starts at ${drawX}`);
  assert.ok(drawY >= 0 && drawX < 1280);
});

test('landscape drawing stays clear of the duration badge corner', () => {
  const svg = thumbnailSvg(landscape, { scene: 0, at: 1000, title: 'T' }, measure);
  const [, y] = svg.match(/<g transform="translate\((\d+),(\d+)\)" clip-path/)!.slice(1).map(Number);
  // The drawing's own scale sits right after its clipped group.
  const scale = Number(svg.match(/clip-path="url\(#thumb-focus\)"><g transform="scale\(([\d.]+)\)/)![1]);
  assert.ok(y + 720 * scale <= 720 - 50);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileTimeline, FrameText } from '../src/engine/timeline.ts';
import { thumbnailSvg, titleLayout, THUMB_SIZE } from '../src/engine/thumbnail.ts';
import type { Project } from '../src/engine/types.ts';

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
  const y = Number(svg.match(/<text x="\d+" y="(\d+)"/)![1]);
  const cropTop = (THUMB_SIZE[1] - THUMB_SIZE[0] * 5 / 4) / 2;
  assert.ok(y - layoutFont(svg) * 0.85 >= cropTop);
});

test('a title of only bars is rejected', () => {
  assert.throws(() => titleLayout('|', measure));
});

function layoutFont(svg: string): number {
  return Number(svg.match(/font-size="(\d+)"/)![1]);
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inkStroke, Pen } from '../src/engine/ink.ts';
import { compileTimeline } from '../src/engine/timeline.ts';
import { parseComponent, sceneParts } from '../src/engine/components.ts';
import type { ElementAnimation, GroupEl, Project, ShapeElement } from '../src/engine/types.ts';

const LINE = 'M 0 0 L 200 0';
const INK_RED = '#d6454f';
const numbers = (d: string) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const xs = (d: string) => numbers(d).filter((_, i) => i % 2 === 0);
const pens = (d: string) => (d.match(/M/g) ?? []).length;

const anim = (patch: Partial<ElementAnimation> = {}): ElementAnimation =>
  ({ entrance: 'draw', start: 0, duration: 1000, motion: 'none', amount: 3, period: 2000, ...patch });
const project = (element: ShapeElement | GroupEl): Project =>
  ({ id: 'a', name: 'A', size: [300, 300], paper: 'plain', scenes: [{ duration: 4000, caption: '', elements: [element] }] });
const rect = (patch: object = {}): ShapeElement =>
  ({ type: 'rect', x: 20, y: 20, w: 200, h: 200, stroke: INK_RED, width: 6, animation: anim(), ...patch });
// Ink outlines are filled with the stroke colour; sketch ones are stroked with it.
const inkPath = (svg: string) => new RegExp(`<path d="([^"]*)" fill="${INK_RED}"`).exec(svg)?.[1] ?? '';

test('ink stroke grows along the line and is repeatable', () => {
  const ink = inkStroke(LINE, 6, 1);
  assert.equal(ink(0), '');
  const half = Math.max(...xs(ink(0.5)));
  assert.ok(half > 90 && half < 110, `half way at ${half}`);
  assert.ok(Math.max(...xs(ink(1))) > 195, 'reaches the end');
  assert.equal(ink(0.5), inkStroke(LINE, 6, 1)(0.5));
  assert.notEqual(ink(1), inkStroke(LINE, 6, 2)(1), 'seed changes the pressure');
});

test('ink stroke is thinner at its ends than in the middle', () => {
  const points = numbers(inkStroke(LINE, 10, 1)(1));
  const reach = (from: number, to: number) => {
    const ys = points.filter((_, i) => i % 2 === 1 && points[i - 1] >= from && points[i - 1] <= to);
    return Math.max(...ys) - Math.min(...ys);
  };
  assert.ok(reach(0, 6) < reach(80, 120));
});

test('pen lifts at sharp corners but not along a smooth curve', () => {
  // rough.js writes every segment as its own "M ... C ..." run.
  assert.equal(pens(inkStroke('M 0 0 L 100 0 M 100 0 L 100 100', 6, 1)(1)), 2);
  assert.equal(pens(inkStroke('M 0 0 L 100 0 M 101 1 L 200 15', 6, 1)(1)), 1);
});

test('a wobbly rough.js curve stays one stroke, its corners stay corners', () => {
  const look = { stroke: INK_RED, width: 6, pen: Pen.Ink, animation: anim() };
  const wave = (count: number) => Array.from({ length: count }, (_, i): [number, number] =>
    [20 + i * 240 / (count - 1), 150 + Math.sin(i / (count - 1) * 9) * 28]);
  // Many copies: each gets its own wobble.
  const strokes = (points: [number, number][]) => {
    const p = project({ ...look, type: 'path', points });
    p.scenes[0].elements = Array.from({ length: 40 }, () => p.scenes[0].elements[0]);
    return [...compileTimeline(p).frame(1500).matchAll(new RegExp(`<path d="([^"]*)" fill="${INK_RED}"`, 'g'))].map((m) => pens(m[1]));
  };
  for (const count of [12, 25]) { assert.deepEqual([...new Set(strokes(wave(count)))], [1], `${count} points`); }
  assert.deepEqual([...new Set(strokes([[20, 20], [200, 20], [200, 200]]))], [2]);
});

test('tiny lines never produce broken numbers', () => {
  for (const d of ['M 5 5 L 5 5', 'M 5 5 L 5.2 5']) {
    for (const p of [0, 0.01, 0.5, 1]) { assert.doesNotMatch(inkStroke(d, 3, 1)(p), /NaN|Infinity/); }
  }
});

test('shapes without a pen, or with sketch, draw as before', () => {
  const plain = compileTimeline(project(rect())).frame(600);
  assert.equal(compileTimeline(project(rect({ pen: Pen.Sketch }))).frame(600), plain);
  assert.equal(inkPath(plain), '');
});

test('every outlined shape draws in ink, repeatably', () => {
  const look = { stroke: INK_RED, width: 6, pen: Pen.Ink, animation: anim() };
  const shapes: ShapeElement[] = [rect({ pen: Pen.Ink }),
    { ...look, type: 'ellipse', cx: 100, cy: 100, w: 90, h: 60 },
    { ...look, type: 'polygon', points: [[10, 10], [90, 10], [50, 80]] },
    { ...look, type: 'path', points: [[10, 10], [60, 30], [120, 20]] },
    { ...look, type: 'line', x1: 10, y1: 10, x2: 100, y2: 80 },
    { ...look, type: 'arrow', from: [10, 10], to: [100, 80] }];
  for (const shape of shapes) {
    const frame = compileTimeline(project(shape)).frame(1500);
    assert.ok(inkPath(frame), shape.type);
    assert.equal(compileTimeline(project(shape)).frame(1500), frame, shape.type);
  }
});

test('ink keeps the rough.js fill, and no stroke means no outline', () => {
  const hatched = compileTimeline(project(rect({ pen: Pen.Ink, fill: '#f2c14e', fillStyle: 'hachure' }))).frame(1500);
  assert.match(hatched, /stroke="#f2c14e"/);
  assert.ok(inkPath(hatched));
  const bare = compileTimeline(project(rect({ pen: Pen.Ink, stroke: 'none', fill: '#f2c14e' }))).frame(1500);
  assert.equal((bare.match(/<path /g) ?? []).length, 1);
});

test('erase un-draws ink the way it was drawn', () => {
  const t = compileTimeline(project(rect({ pen: Pen.Ink, animation: anim({ exit: 'erase', exitStart: 2000, exitDuration: 1000 }) })));
  assert.equal(inkPath(t.frame(2500)), inkPath(t.frame(500)));
  assert.equal(inkPath(t.frame(3500)), '');
});

test('morph uses the pen of the shape it is showing', () => {
  const to = { type: 'ellipse' as const, cx: 100, cy: 100, w: 90, h: 90, stroke: INK_RED, width: 6, pen: Pen.Ink };
  const t = compileTimeline(project(rect({ animation: anim({ morph: { start: 2000, duration: 1000, to } }) })));
  assert.equal(inkPath(t.frame(2200)), '');
  assert.ok(inkPath(t.frame(2800)));
  assert.ok(inkPath(t.frame(3500)));
});

test('components keep the pen, even turned, and reject unknown ones', () => {
  const part = { type: 'rect', x: 0, y: 0, w: 50, h: 50, stroke: 'ink', pen: 'ink' };
  const component = { id: 'c', name: 'C', size: [100, 100], elements: [part] };
  const parsed = parseComponent(component);
  assert.equal((parsed.elements[0] as { pen?: string }).pen, 'ink');
  const turned = sceneParts([{ ...parsed, type: 'group', componentId: 'c', x: 0, y: 0, scale: 1, rotation: 30 }]);
  assert.equal((turned[0] as { pen?: string }).pen, 'ink');
  assert.throws(() => parseComponent({ ...component, elements: [{ ...part, pen: 'crayon' }] }), /Unknown pen/);
});

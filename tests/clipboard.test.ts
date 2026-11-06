import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyElements, pasteElements } from '../src/engine/clipboard.ts';
import { elementAnimations } from '../src/engine/timeline.ts';
import type { GroupEl, Scene } from '../src/engine/types.ts';

const anim = (start: number, duration = 1000) => ({ entrance: 'draw' as const, start, duration, motion: 'none' as const, amount: 3, period: 2400 });
const rect = (x: number, start?: number) => ({ type: 'rect' as const, x, y: 100, w: 50, h: 50, ...(start === undefined ? {} : { animation: anim(start) }) });

test('copying keeps each shape\'s timing, even when it came from array order', () => {
  const scene: Scene = { caption: '', duration: 6000, elements: [rect(0), rect(100), rect(200)] };
  const items = copyElements(scene, [2, 1]);
  assert.deepEqual(items.map((e) => e.animation?.start), [elementAnimations(scene)[1].start, elementAnimations(scene)[2].start],
    'in scene order, with the start they really had');
});

test('pasting into another scene keeps positions and gaps, after what is there', () => {
  const items = [rect(10, 500), rect(80, 1500)];
  const target: Scene = { caption: '', duration: 10000, elements: [rect(300, 0)] };
  const { scene, indexes } = pasteElements(target, items, { offset: 0, intoComponent: false });
  assert.deepEqual(indexes, [1, 2]);
  const pasted = scene.elements.slice(1);
  assert.deepEqual(pasted.map((e) => (e as { x: number }).x), [10, 80]);
  assert.deepEqual(pasted.map((e) => e.animation?.start), [1000, 2000], 'starts after the 1 s shape, 1 s apart as before');
});

test('pasting in the same scene shifts the copy so it is visible', () => {
  const { scene } = pasteElements({ caption: '', duration: 8000, elements: [] }, [rect(10, 0)], { offset: 20, intoComponent: false });
  assert.equal((scene.elements[0] as { x: number; y: number }).x, 30);
  assert.equal((scene.elements[0] as { x: number; y: number }).y, 120);
});

test('pasting a component into the component editor brings in its parts', () => {
  const group: GroupEl = { type: 'group', componentId: 'c', id: 'c', name: 'C', size: [100, 100], x: 50, y: 50, scale: 1, rotation: 0,
    elements: [rect(0), rect(20)], animation: anim(0) };
  const { scene, indexes } = pasteElements({ caption: '', elements: [] }, [group], { offset: 0, intoComponent: true });
  assert.equal(indexes.length, 2);
  assert.ok(scene.elements.every((e) => e.type === 'rect'));
  assert.equal((scene.elements[1] as { x: number }).x, 70, 'parts placed where the component was');
});

test('pasted copies are separate from the clipboard', () => {
  const items = [rect(10, 0)];
  const { scene } = pasteElements({ caption: '', elements: [] }, items, { offset: 0, intoComponent: false });
  (scene.elements[0] as { x: number }).x = 999;
  assert.equal(items[0].x, 10);
});

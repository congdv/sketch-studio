import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseComponent, placeComponent, syncComponent } from '../src/engine/components.ts';
import { bounds, moveElement } from '../src/engine/geometry.ts';

const drawing = { id: 'server', name: 'Server', size: [200, 100], elements: [
  { type: 'rect', x: 10, y: 10, w: 180, h: 80, fill: 'lightBlue' },
] };

test('component instances move as a whole without changing their definition', () => {
  const definition = parseComponent(drawing);
  const instance = placeComponent(definition, [50, 60]);
  const moved = moveElement(instance, 30, -20);
  assert.deepEqual(bounds(moved), { x: 80, y: 40, w: 200, h: 100 });
  assert.deepEqual(definition, drawing);
});

test('component bounds follow scale and rotation', () => {
  const instance = { ...placeComponent(parseComponent(drawing), [50, 60]), scale: 2, rotation: 90 };
  const box = bounds(instance);
  assert.ok(Math.abs(box.x - (-150)) < 0.0001);
  assert.ok(Math.abs(box.w - 200) < 0.0001);
  assert.ok(Math.abs(box.h - 400) < 0.0001);
});

test('saving a component updates its instances while retaining placement', () => {
  const definition = parseComponent(drawing);
  const instance = { ...placeComponent(definition, [50, 60]), scale: 2, rotation: 30 };
  const project = { id: 'p', name: 'Lesson', size: [744, 860] as [number, number], scenes: [{ caption: '', elements: [instance] }] };
  const updated = syncComponent(project, { ...definition, name: 'Updated', elements: [] });
  assert.deepEqual(updated.scenes[0].elements[0], { ...instance, name: 'Updated', elements: [] });
  assert.equal(project.scenes[0].elements[0].elements.length, 1);
});

for (const bad of [null, {}, { ...drawing, size: [0, 100] },
  { ...drawing, elements: [{ type: 'script', text: 'bad' }] },
  { ...drawing, elements: [{ type: 'rect', x: 'bad', y: 0, w: 10, h: 10 }] },
  { ...drawing, elements: [{ type: 'polygon', points: [] }] }]) {
  test(`rejects malformed component ${JSON.stringify(bad)}`, () => {
    assert.throws(() => parseComponent(bad));
  });
}

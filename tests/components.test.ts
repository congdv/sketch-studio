import { test } from 'node:test';
import assert from 'node:assert/strict';
import { componentUses, componentVariant, groupComponent, saveCopy, partsOf, replaceParts, shapesInside, parseComponent, placeComponent, syncComponent } from '../src/engine/components.ts';
import { bounds, moveElement } from '../src/engine/geometry.ts';
import type { DrawingComponent, GroupEl, Project } from '../src/engine/types.ts';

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

test('componentUses counts placed copies across projects',()=>{
  const c=parseComponent(drawing);
  const scene={caption:'',elements:[placeComponent(c,[0,0]),placeComponent(c,[10,10]),{type:'text' as const,x:0,y:0,text:'x'}]};
  const project={id:'p',name:'P',size:[400,400] as [number,number],scenes:[scene,{caption:'',elements:[placeComponent(c,[5,5])]}]};
  assert.equal(componentUses([project,project],c.id),6);
  assert.equal(componentUses([project],'other'),0);
});

test('saving a resized component keeps each copy inside its old footprint', () => {
  const definition = parseComponent(drawing);
  const instance = { ...placeComponent(definition, [50, 60]), scale: 1 };
  const project = { id: 'p', name: 'L', size: [744, 860] as [number, number], scenes: [{ caption: '', elements: [instance] }] };
  const bigger = { ...definition, size: [400, 400] as [number, number] };
  const el = syncComponent(project, bigger).scenes[0].elements[0];
  if (el.type !== 'group') { throw new Error('expected group'); }
  assert.equal(el.scale, 0.25, 'fits the old 200×100 box');
  assert.deepEqual([el.x, el.y], [50, 60]);
});

test('groupComponent turns picked shapes into one placed component in the same spot', () => {
  const title = { type: 'text' as const, x: 120, y: 160, text: 'PROVINCES', size: 20 };
  const box = { type: 'rect' as const, x: 100, y: 100, w: 200, h: 150 };
  const other = { type: 'ellipse' as const, cx: 500, cy: 500, w: 20, h: 20 };
  const scene = { caption: '', duration: 8000, elements: [other, box, title] };
  const { elements, component } = groupComponent(scene, [1, 2], 'Provinces', 'c-1');
  assert.equal(elements.length, 2);
  assert.deepEqual(elements[0], other);
  const group = elements[1];
  if (group.type !== 'group') { throw new Error('expected group'); }
  assert.equal(group.componentId, 'c-1');
  assert.deepEqual(bounds(group), bounds({ ...group }));
  assert.deepEqual([Math.round(group.x), Math.round(group.y)], [100, 100]);
  assert.deepEqual(component.size, [200, 150]);
  assert.equal(component.elements.length, 2);
  assert.ok(group.animation, 'keeps the timing of the picked shapes');
});

test('groupComponent flattens a placed component into plain parts', () => {
  const inner = { ...placeComponent(parseComponent(drawing), [0, 0]), scale: 0.5 };
  const label = { type: 'text' as const, x: 0, y: 120, text: 'Server', size: 20 };
  const { component } = groupComponent({ caption: '', elements: [inner, label] }, [0, 1], 'Box', 'c-2');
  assert.ok(component.elements.every((e) => e.type !== ('group' as string)));
  const rect = component.elements.find((e) => e.type === 'rect');
  assert.ok(rect && rect.type === 'rect' && rect.w === 90, 'scaled with the copy');
});

test('shapesInside finds shapes drawn inside a picked shape', () => {
  const box = { type: 'rect' as const, x: 100, y: 100, w: 200, h: 150 };
  const label = { type: 'text' as const, x: 120, y: 160, text: 'A', size: 20 };
  const outside = { type: 'ellipse' as const, cx: 500, cy: 500, w: 20, h: 20 };
  assert.deepEqual(shapesInside([label, box, outside], 1), [0]);
  assert.deepEqual(shapesInside([label, box, outside], 2), []);
});

test('partsOf cuts picked parts out as a small drawing at the origin', () => {
  const a = { type: 'rect' as const, x: 100, y: 50, w: 40, h: 20 };
  const b = { type: 'ellipse' as const, cx: 200, cy: 100, w: 20, h: 20 };
  const c = { type: 'text' as const, x: 0, y: 300, text: 'far' };
  const cut = partsOf([a, b, c], [1, 0], 'Yukon');
  assert.equal(cut.name, 'Yukon');
  assert.deepEqual(cut.size, [110, 60]);
  assert.deepEqual(cut.elements.map((e) => bounds(e).x), [0, 90]);
});

test('replaceParts swaps picked parts for a new drawing fitted into their spot', () => {
  const a = { type: 'rect' as const, x: 100, y: 100, w: 200, h: 100 };
  const keep = { type: 'ellipse' as const, cx: 500, cy: 500, w: 20, h: 20 };
  const drawing = { size: [100, 100] as [number, number], elements: [
    { type: 'rect' as const, x: 0, y: 0, w: 100, h: 100 },
    { type: 'line' as const, x1: 0, y1: 0, x2: 100, y2: 100 },
  ] };
  const next = replaceParts([keep, a], [1], drawing);
  assert.equal(next.length, 3);
  assert.deepEqual(next[0], keep, 'other parts untouched');
  assert.deepEqual(bounds(next[1]), { x: 150, y: 100, w: 100, h: 100 }, 'fitted and centred, proportions kept');
  assert.equal(next[2].type, 'line');
});

test('component parts keep their fill style, angle and gap', () => {
  const c = parseComponent({ id: 'f', name: 'F', size: [100, 100], elements: [
    { type: 'rect', x: 0, y: 0, w: 50, h: 50, fill: 'red', fillStyle: 'cross-hatch', hachureAngle: 30, hachureGap: 6 }] });
  const part = c.elements[0] as { fillStyle?: string; hachureAngle?: number; hachureGap?: number };
  assert.deepEqual([part.fillStyle, part.hachureAngle, part.hachureGap], ['cross-hatch', 30, 6]);
  assert.throws(() => parseComponent({ id: 'f', name: 'F', size: [1, 1], elements: [{ type: 'rect', x: 0, y: 0, w: 1, h: 1, fillStyle: 'paint' }] }), /fill style/i);
});

test('component parts keep their hidden flag', () => {
  const c = parseComponent({ id: 'h', name: 'H', size: [10, 10], elements: [{ type: 'rect', x: 0, y: 0, w: 5, h: 5, hidden: true }, { type: 'text', x: 0, y: 0, text: 'a', hidden: true }] });
  assert.deepEqual(c.elements.map((e) => e.hidden), [true, true]);
});

test('duplicating a placed component makes its own variation in the library', () => {
  const source: DrawingComponent = { id: 'map', name: 'Map', size: [100, 100], elements: [{ type: 'rect', x: 0, y: 0, w: 10, h: 10 }] };
  const placed = { ...placeComponent(source, [50, 60]), scale: 2, rotation: 15 };
  const { component, copy } = componentVariant(placed, [source], 'map-2');
  assert.equal(component.id, 'map-2');
  assert.equal(component.name, 'Map copy');
  assert.deepEqual(component.elements, source.elements);
  assert.equal(copy.componentId, 'map-2', 'the copy points at the new component');
  assert.deepEqual([copy.scale, copy.rotation], [2, 15], 'keeps its size and turn');

  // Editing the original no longer touches the copy.
  const project: Project = { id: 'p', name: 'P', size: [744, 860], paper: 'plain', scenes: [{ caption: '', elements: [placed, copy] }] };
  const edited = syncComponent(project, { ...source, elements: [] });
  assert.equal((edited.scenes[0].elements[0] as GroupEl).elements.length, 0);
  assert.equal((edited.scenes[0].elements[1] as GroupEl).elements.length, 1);
});

test('variation names stay unique', () => {
  const source: DrawingComponent = { id: 'a', name: 'Map', size: [10, 10], elements: [] };
  const taken = [source, { ...source, id: 'b', name: 'Map copy' }];
  assert.equal(componentVariant(placeComponent(source, [0, 0]), taken, 'c').component.name, 'Map copy 2');
});

test('editing a placed copy changes only that copy, never the library', () => {
  const source: DrawingComponent = { id: 'map', name: 'Map', size: [100, 100], elements: [{ type: 'rect', x: 0, y: 0, w: 10, h: 10 }] };
  const a = { ...placeComponent(source, [0, 0]), scale: 2 };
  const b = placeComponent(source, [200, 0]);
  const project: Project = { id: 'p', name: 'P', size: [744, 860], paper: 'plain', scenes: [{ caption: '', elements: [a, b] }] };

  const edited: DrawingComponent = { ...source, name: 'Map (red)', elements: [{ type: 'rect', x: 0, y: 0, w: 10, h: 10, stroke: 'red' }] };
  const next = saveCopy(project, 0, 0, edited);
  const [copyA, copyB] = next.scenes[0].elements as GroupEl[];
  assert.equal((copyA.elements[0] as { stroke?: string }).stroke, 'red', 'the edited copy changed');
  assert.equal(copyA.scale, 2, 'keeps its place and size');
  assert.equal(copyA.detached, true);
  assert.equal(copyB.elements[0], b.elements[0], 'the other copy is untouched');

  // Later library edits no longer reach the edited copy, and it no longer counts as a use.
  const synced = syncComponent(next, { ...source, elements: [] });
  assert.equal((synced.scenes[0].elements[0] as GroupEl).elements.length, 1);
  assert.equal((synced.scenes[0].elements[1] as GroupEl).elements.length, 0);
  assert.equal(componentUses([next], 'map'), 1);
});

test('duplicating an edited copy keeps its edits, not the library drawing', () => {
  const source: DrawingComponent = { id: 'map', name: 'Map', size: [100, 100], elements: [{ type: 'rect', x: 0, y: 0, w: 10, h: 10 }] };
  const edited = { ...placeComponent(source, [0, 0]), detached: true, elements: [{ type: 'ellipse' as const, cx: 5, cy: 5, w: 10, h: 10 }] };
  assert.equal(componentVariant(edited, [source], 'new').component.elements[0].type, 'ellipse');
});

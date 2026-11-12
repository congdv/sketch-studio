import test from 'node:test';
import assert from 'node:assert/strict';
import { exportProject } from '../server/media/validate.ts';
import { parseComponent, placeComponent, syncComponent, componentVariant } from '../src/engine/components.ts';
import { parseProject } from '../src/engine/validate.ts';
import { componentDraft, draftDrawing } from '../src/engine/componentDraft.ts';
import type { Project, SceneElement, ShapeSound } from '../src/engine/types.ts';

const sound: ShapeSound = { choice: 'whoosh', volume: 0.5 };
const rect = { type: 'rect' as const, x: 0, y: 0, w: 50, h: 50, sound };
const component = { id: 'c', name: 'Component', size: [100, 100] as [number, number], elements: [rect], sound };
const fixture = (): Project => structuredClone({ id: 'p', name: 'Settings', size: [200, 300], soundEffects: { enabled: true, volume: 0.2 }, scenes: [{ caption: '', duration: 2000, elements: [rect, { type: 'text', x: 0, y: 0, text: 'Hi', sound }, { type: 'figure', x: 50, y: 100, height: 80, actions: [], sound }, placeComponent(component, [0, 0])] }] } as Project);

test('export validation preserves sound settings on shapes, text, figures and groups', () => {
  const parsed = exportProject(fixture());
  assert.deepEqual(parsed.soundEffects, { enabled: true, volume: 0.2 });
  for (const element of parsed.scenes[0].elements) { assert.deepEqual(element.sound, sound); }
  const legacy = fixture();
  delete legacy.soundEffects;
  for (const element of legacy.scenes[0].elements) { delete element.sound; }
  assert.equal(exportProject(legacy).soundEffects, undefined);
});

test('library parsing and synchronization keep instance sound choices', () => {
  const parsed = parseComponent(component);
  assert.deepEqual(parsed.sound, sound);
  assert.deepEqual(parsed.elements[0].sound, sound);
  const p = fixture();
  p.scenes[0].elements[3].sound = { choice: 'off', volume: 1 };
  const updated = syncComponent(p, { ...parsed, sound: { choice: 'pop', volume: 1 } });
  assert.deepEqual(updated.scenes[0].elements[3].sound, { choice: 'off', volume: 1 });
});

test('invalid sound settings are rejected before save or export', () => {
  for (const invalid of [null, {}, { enabled: 'yes', volume: 1 }, { enabled: true, volume: -1 }, { enabled: true, volume: 1.1 }, { enabled: true, volume: NaN }]) {
    const p = { ...fixture(), soundEffects: invalid };
    assert.throws(() => exportProject(p), /sound/i);
    assert.throws(() => parseProject(JSON.stringify(p)), /sound/i);
  }
  for (const invalid of [null, {}, { choice: 'invalid', volume: 1 }, { choice: 'pop', volume: Infinity }, { choice: 'auto', volume: -1 }]) {
    for (let i = 0; i < 4; i++) {
      const p = fixture();
      p.scenes[0].elements[i] = { ...p.scenes[0].elements[i], sound: invalid } as SceneElement;
      assert.throws(() => exportProject(p), /sound/i);
      assert.throws(() => parseProject(JSON.stringify(p)), /sound/i);
    }
  }
});


test('component variants keep defaults on future placements', () => {
  const placed = placeComponent(component, [0, 0]);
  for (const source of [[component], []]) {
    const variant = componentVariant(placed, source, 'variant');
    assert.deepEqual(variant.component.sound, sound);
    assert.deepEqual(placeComponent(variant.component, [10, 20]).sound, sound);
  }
});

test('editing a component keeps its sound default through the project-shaped draft', () => {
  const c = { ...component, sound: { choice: 'off' as const, volume: 1 } };
  const draft = componentDraft(c, [{ text: 'Guide', start: 0, end: 5000 }]);
  draft.name = 'Edited';
  const saved = parseComponent(draftDrawing(parseProject(JSON.stringify(draft))));
  assert.deepEqual(placeComponent(saved, [0, 0]).sound, { choice: 'off', volume: 1 });
  assert.equal(saved.name, 'Edited');
  assert.equal(draft.scenes[0].duration, 5000);
  assert.equal(draft.cc, false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChatDraft } from '../src/engine/lesson.ts';

const element = { shape: { type: 'ellipse', cx: 280, cy: 300, w: 80, h: 80 }, start: 1, duration: 2 };
const scene = { title: 'Sun', narration: 'A bright sun.', caption: 'Sunlight', duration: 8, elements: [element] };
const json = JSON.stringify({ id: 'existing', name: 'Light', scenes: [scene] });

test('chat creates independent editable projects, even if the reply includes an id or a code fence', () => {
  const p = parseChatDraft('```json\n' + json + '\n```');
  assert.notEqual(p.id, 'existing');
  assert.notEqual(p.id, parseChatDraft(json).id);
  assert.equal(p.scenes[0].duration, 8000);
  assert.equal(p.scenes[0].elements[0].animation?.start, 1000);
  assert.equal(p.scenes[0].elements[0].type, 'ellipse');
});

test('malformed or incomplete drafts fail before saving', () => {
  assert.throws(() => parseChatDraft('hello'), /JSON/);
  assert.throws(() => parseChatDraft(json.replace('ellipse', 'image')), /shape|type/i);
  assert.throws(() => parseChatDraft(JSON.stringify({ name: 'X', scenes: [{ ...scene, elements: [] }] })), /Scene 1/);
  assert.throws(() => parseChatDraft(JSON.stringify({ name: 'X', scenes: Array(4).fill({ ...scene, duration: 60 }) })), /180/);
});

test('draft import reuses library drawings and ignores untrusted media fields', () => {
  const library = [{ id: 'sun', name: 'Sun', size: [100, 100] as [number, number],
    elements: [{ type: 'ellipse' as const, cx: 50, cy: 50, w: 80, h: 80 }] }];
  const placed = { ...element, shape: { type: 'component', name: 'Sun', x: 150, y: 300 } };
  const source = JSON.stringify({ name: 'Light', scenes: [{ ...scene, audio: { id: 'private' }, elements: [placed] }] });
  assert.throws(() => parseChatDraft(source), /No component/);
  const result = parseChatDraft(source, library);
  assert.equal(result.scenes[0].audio, undefined);
  assert.equal(result.scenes[0].elements[0].type, 'group');
});

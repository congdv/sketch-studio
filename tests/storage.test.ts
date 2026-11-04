import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Collection, readStudio, readVoice, removeItem, writeItem, writeState, writeVoice } from '../server/storage/files.ts';

async function withDir(run: (dir: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), 'studio-data-'));
  try { await run(dir); } finally { await rm(dir, { recursive: true, force: true }); }
}

const project = { id: 'p1', name: 'DNS', size: [744, 860], scenes: [{ caption: '', elements: [] }] };
const component = { id: 'c1', name: 'Server', size: [200, 100], elements: [] };

test('an empty folder reads as an empty studio', () => withDir(async (dir) => {
  assert.deepEqual(await readStudio(dir), { projects: [], components: [], currentId: null });
}));

test('projects, components and state round-trip as readable JSON files', () => withDir(async (dir) => {
  await writeItem(dir, Collection.Projects, 'p1', project);
  await writeItem(dir, Collection.Components, 'c1', component);
  await writeState(dir, { currentId: 'p1' });
  assert.deepEqual(await readStudio(dir), { projects: [project], components: [component], currentId: 'p1' });
  const text = await readFile(join(dir, 'projects', 'p1.json'), 'utf8');
  assert.ok(text.includes('\n  "name": "DNS"'), 'pretty printed for people and agents');
  assert.deepEqual(await readdir(join(dir, 'projects')), ['p1.json'], 'no temp files left behind');
}));

test('removing an item deletes its file and tolerates missing ones', () => withDir(async (dir) => {
  await writeItem(dir, Collection.Projects, 'p1', project);
  await removeItem(dir, Collection.Projects, 'p1');
  await removeItem(dir, Collection.Projects, 'p1');
  assert.deepEqual((await readStudio(dir)).projects, []);
}));

test('ids that could escape the folder are rejected', () => withDir(async (dir) => {
  await assert.rejects(writeItem(dir, Collection.Projects, '../evil', project), /id/);
  await assert.rejects(writeItem(dir, Collection.Projects, 'a/b', project), /id/);
  await assert.rejects(removeItem(dir, Collection.Components, '..'), /id/);
}));

test('voice settings are one readable file, empty until saved', () => withDir(async (dir) => {
  assert.equal(await readVoice(dir), null);
  await writeVoice(dir, { gap: 300, rhythms: {} });
  assert.deepEqual(await readVoice(dir), { gap: 300, rhythms: {} });
  assert.ok((await readFile(join(dir, 'voice.json'), 'utf8')).includes('\n  "gap": 300'));
}));

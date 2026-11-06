import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { diskMemory, itemPath, watchStudio, type DiskChange } from '../server/storage/watch.ts';
import { jsonText, writeItem } from '../server/storage/files.ts';

test('only project and component JSON files count as items', () => {
  assert.deepEqual(itemPath(join('projects', 'abc-1.json')), { collection: 'projects', id: 'abc-1' });
  assert.deepEqual(itemPath(join('components', 'c_2.json')), { collection: 'components', id: 'c_2' });
  assert.equal(itemPath(join('projects', 'abc.json.123.tmp')), null, 'temp files from atomic writes');
  assert.equal(itemPath('state.json'), null);
  assert.equal(itemPath('voice.json'), null);
  assert.equal(itemPath(join('projects', 'bad id.json')), null);
});

test('disk memory reports only real news', () => {
  const memory = diskMemory();
  memory.wrote('a', 'one');
  assert.equal(memory.isNews('a', 'one'), false, 'the server wrote this itself');
  assert.equal(memory.isNews('a', 'two'), true, 'an outside edit');
  assert.equal(memory.isNews('a', 'two'), false, 'already announced');
  memory.removed('a');
  assert.equal(memory.isNews('a', null), false, 'the server deleted it itself');
  assert.equal(memory.isNews('b', null), true, 'an outside delete');
});

const until = async (check: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!check() && Date.now() < end) { await new Promise((r) => setTimeout(r, 25)); }
};

test('outside edits are reported once, own writes are not', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-watch-'));
  await mkdir(join(dir, 'projects'), { recursive: true });
  const memory = diskMemory();
  const seen: DiskChange[] = [];
  const stop = watchStudio(dir, memory, (change) => { seen.push(change); });
  try {
    // An agent writes a file the atomic way (temp file, then rename).
    const file = join(dir, 'projects', 'p1.json');
    await writeFile(`${file}.9.tmp`, '{"id":"p1","n":1}');
    await rename(`${file}.9.tmp`, file);
    await until(() => seen.length > 0);
    assert.deepEqual(seen.map((c) => [c.collection, c.id, c.text !== null]), [['projects', 'p1', true]]);

    // The studio saves through its own API: no echo.
    const item = { id: 'p1', n: 2 };
    memory.wrote(file, jsonText(item));
    await writeItem(dir, 'projects', 'p1', item);
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(seen.length, 1);

    // An agent deletes it.
    await rm(file);
    await until(() => seen.length > 1);
    assert.equal(seen[1].text, null);
  } finally {
    stop();
    await rm(dir, { recursive: true, force: true });
  }
});

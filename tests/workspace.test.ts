import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const cli = resolve('scripts/studio.ts');
const runner = '.sketch-studio/run.mjs';
function scratch(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'studio workspace '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function run(...args: string[]) {
  return execFileSync(process.execPath, args, { encoding: 'utf8', stdio: 'pipe' }).trim();
}

test('two external workspaces keep projects, frames and agent instructions separate', t => {
  const root = scratch(t);
  const a = join(root, 'First folder');
  const b = join(root, 'Second');
  for (const dir of [a, b]) {
    run(cli, 'init', dir);
    assert.ok(!existsSync(join(dir, 'package.json')));
    for (const agent of ['.agents', '.claude']) {
      const skills = join(dir, agent, 'skills');
      assert.equal(readdirSync(skills).length, 4);
      const text = readFileSync(join(skills, 'make-video/SKILL.md'), 'utf8');
      assert.ok(text.includes(runner));
      assert.ok(!text.includes('npm run studio'));
    }
  }
  const draft = readFileSync('docs/chat-prompt.md', 'utf8').split('\n').find(s => s.startsWith('{"name"'))!;
  writeFileSync(join(a, 'draft.json'), draft);
  const id = run(join(a, runner), 'create', 'draft.json');
  assert.ok(existsSync(join(a, 'studio-data/projects', id + '.json')));
  assert.ok(run(join(a, runner), 'projects').includes(id));
  assert.ok(run(join(a, runner), 'schema').includes('interface Project'));
  assert.ok(run(join(a, runner), 'validate', `studio-data/projects/${id}.json`).includes(id));
  assert.throws(() => run(join(a, runner), 'validate', 'draft.json'), /Invalid project/);
  const guide = readFileSync(join(a, '.sketch-studio/agent-workflow.md'), 'utf8');
  assert.ok(!/npm run|src\/engine|server\/storage/.test(guide));
  assert.ok(run(join(a, runner), 'help').includes(runner));
  assert.equal(run(join(b, runner), 'projects'), '');
  run(join(a, runner), 'frame', id);
  assert.ok(existsSync(join(a, '.studio-media/frames', id + '-scene1.png')));
  run(join(a, runner), 'thumbnail', id, '--title', 'Test', '--out', 'review/thumb.png');
  assert.ok(existsSync(join(a, 'review/thumb.png')));
  assert.ok(!existsSync(join(b, 'review/thumb.png')));
});

test('init preserves existing work, custom instructions and ignore rules on repeat runs', t => {
  const dir = scratch(t);
  writeFileSync(join(dir, 'AGENTS.md'), 'My local notes');
  writeFileSync(join(dir, '.gitignore'), 'custom');
  mkdirSync(join(dir, 'studio-data'));
  writeFileSync(join(dir, 'studio-data/state.json'), '{}');
  run(cli, 'init', dir);
  const ignore = readFileSync(join(dir, '.gitignore'), 'utf8');
  assert.ok(ignore.startsWith('custom\n'));
  assert.ok(ignore.includes('/studio-data/') && ignore.includes('/.studio-media/'));
  run(cli, 'init', dir);
  assert.equal(readFileSync(join(dir, '.gitignore'), 'utf8'), ignore);
  assert.equal(readFileSync(join(dir, 'AGENTS.md'), 'utf8'), 'My local notes');
  assert.equal(readFileSync(join(dir, 'studio-data/state.json'), 'utf8'), '{}');
});

test('init refuses a redirected workspace control folder', t => {
  const dir = scratch(t);
  const other = scratch(t);
  symlinkSync(other, join(dir, '.sketch-studio'), 'junction');
  assert.throws(() => run(cli, 'init', dir), /linked|symlink|directory/);
  assert.deepEqual(readdirSync(other), []);
});

import { createHash } from 'node:crypto';
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installSkills } from '../scripts/skills.ts';

function workspace(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-skills-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const names = ['make-video', 'publish-video', 'review-video', 'video-retro'];

test('both assistants get the same four public skills and a repeat install is a no-op', t => {
  const dir = workspace(t);
  installSkills(dir);
  for (const agent of ['.agents', '.claude']) {
    const folder = join(dir, agent, 'skills');
    assert.deepEqual(readdirSync(folder).sort(), names);
    for (const name of names) {
      const file = join(name, 'SKILL.md');
      assert.equal(readFileSync(join(folder, file), 'utf8'), readFileSync(join('skills', file), 'utf8'));
    }
  }
  assert.equal(installSkills(dir).changed, 0);
});

test('target selection and updates preserve custom skills, including a linked folder', t => {
  const dir = workspace(t);
  const folder = join(dir, '.agents', 'skills');
  const original = join(folder, 'make-video');
  mkdirSync(original, { recursive: true });
  writeFileSync(join(original, 'SKILL.md'), 'personal');
  symlinkSync(original, join(folder, 'review-video'), 'junction');
  const first = installSkills(dir, 'codex');
  assert.equal(first.changed, 2);
  assert.deepEqual(readdirSync(dir), ['.agents']);
  const edited = join(folder, 'video-retro', 'SKILL.md');
  writeFileSync(edited, 'my edits');
  assert.equal(installSkills(dir, 'codex').changed, 0);
  assert.equal(readFileSync(edited, 'utf8'), 'my edits');
  assert.equal(readFileSync(join(original, 'SKILL.md'), 'utf8'), 'personal');
});

test('a linked root cannot redirect installation outside the workspace', t => {
  const dir = workspace(t);
  const outside = workspace(t);
  symlinkSync(outside, join(dir, '.claude'), 'junction');
  assert.equal(installSkills(dir, 'claude').changed, 0);
  assert.deepEqual(readdirSync(outside), []);
  assert.throws(() => installSkills(dir, 'other'), /codex/);
});

test('only unchanged managed copies receive updates', t => {
  const dir = workspace(t);
  const folder = join(dir, '.claude', 'skills', 'make-video');
  installSkills(dir, 'claude');
  const old = 'previous public version';
  writeFileSync(join(folder, 'SKILL.md'), old);
  writeFileSync(join(folder, '.studio-sha256'), createHash('sha256').update(old).digest('hex'));
  assert.equal(installSkills(dir, 'claude').changed, 1);
  assert.equal(readFileSync(join(folder, 'SKILL.md'), 'utf8'), readFileSync('skills/make-video/SKILL.md', 'utf8'));
  assert.equal(installSkills(dir, 'claude').changed, 0);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileSlug } from '../src/engine/filename.ts';

test('a project name becomes a safe, readable file name', () => {
  assert.equal(fileSlug('Why do 2 wheels need 2 brakes?'), 'why-do-2-wheels-need-2-brakes');
  assert.equal(fileSlug('Example — Original backup (before improvements)'), 'example-original-backup-before-improvements');
  assert.equal(fileSlug('Québec & Montréal'), 'quebec-montreal');
  assert.equal(fileSlug('"quotes"/slashes\\and;semicolons'), 'quotes-slashes-and-semicolons');
});

test('empty or symbol-only names fall back, long ones are cut at a word', () => {
  assert.equal(fileSlug('   '), 'sketch-studio-video');
  assert.equal(fileSlug('???'), 'sketch-studio-video');
  const long = fileSlug('word '.repeat(40));
  assert.ok(long.length <= 80 && !long.endsWith('-'), long);
});

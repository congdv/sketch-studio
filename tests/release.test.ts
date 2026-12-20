import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

test('release excludes local projects, samples, backups and recordings', {
  skip: !existsSync('.git'),
}, () => {
  const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0');
  const privatePath = /(^|\/)(\.agents\/skills|\.claude\/skills|studio-data|\.studio-media|outputs|backups|samples|branding)\/|\.(mp4|mov|mp3|m4a|webm)$|\.wav$/i;
  assert.deepEqual(files.filter(file => privatePath.test(file) && !file.startsWith('public/sounds/')), []);
});

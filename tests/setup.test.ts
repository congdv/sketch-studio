import assert from 'node:assert/strict';
import { test } from 'node:test';
import { voiceChoice, pythonCommands } from '../src/engine/setup.ts';
import { voicePython } from '../server/voice/python.ts';

test('optional downloads require explicit consent', () => {
  assert.equal(voiceChoice([], false), 'skip');
  assert.equal(voiceChoice([], true), 'ask');
  assert.equal(voiceChoice(['--no-f5'], true), 'skip');
  assert.equal(voiceChoice(['--f5'], false), 'install');
  assert.throws(() => voiceChoice(['--f5', '--no-f5'], true));
  assert.throws(() => voiceChoice(['--unknown'], false));
});

test('Python discovery supports the Windows launcher and versioned interpreters', () => {
  assert.deepEqual(pythonCommands('win32')[0], ['py', '-3.11']);
  assert.deepEqual(pythonCommands('linux')[0], ['python3.11']);
});

test('custom voice settings take precedence, then managed and legacy environments', () => {
  assert.equal(voicePython('custom', () => true), 'custom');
  assert.match(voicePython('', () => true), /\.venv-f5/);
  assert.match(voicePython('', path => path.includes('Projects')), /Projects/);
  assert.equal(voicePython('', () => false), '');
});

test('a partially installed environment is unavailable until setup succeeds', () => {
  assert.equal(voicePython('', path => path.includes('.venv-f5') && !path.endsWith('.studio-ready')), '');
});

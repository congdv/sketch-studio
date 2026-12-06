import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VideoFormat, videoFormat, exportSize, formatLimits, previewHeight } from '../src/engine/format.ts';
import { exportProject } from '../server/media/validate.ts';
import type { Project } from '../src/engine/types.ts';

const MINUTE = 60_000;

// One long scene repeated to reach the wanted total length.
function project(size: [number, number], minutes: number): Project {
  const scene = { title: 's', caption: 'c', narration: '', duration: MINUTE, elements: [] };
  return { id: 'p', name: 'P', size, paper: 'plain', scenes: Array.from({ length: minutes }, () => ({ ...scene })) } as unknown as Project;
}

test('portrait canvas is a Short, landscape is a long video', () => {
  assert.equal(videoFormat([744, 860]), VideoFormat.Short);
  assert.equal(videoFormat([1280, 720]), VideoFormat.Long);
});

test('export size follows the format', () => {
  assert.deepEqual(exportSize([744, 860]), [1080, 1920]);
  assert.deepEqual(exportSize([1280, 720]), [1920, 1080]);
});

test('preview height keeps the export aspect', () => {
  assert.equal(previewHeight([744, 860], 540), 960);
  assert.equal(previewHeight([1280, 720], 960), 540);
});

test('long videos allow more time and parts than Shorts', () => {
  const short = formatLimits(VideoFormat.Short);
  const long = formatLimits(VideoFormat.Long);
  assert.equal(short.maxDuration, 3 * MINUTE);
  assert.ok(long.maxDuration >= 10 * MINUTE);
  assert.ok(long.maxParts > short.maxParts);
});

test('export accepts an 8-minute landscape video', () => {
  assert.doesNotThrow(() => exportProject(project([1280, 720], 8)));
});

test('export still rejects a 4-minute Short', () => {
  assert.throws(() => exportProject(project([744, 860], 4)), /3 minutes/);
});

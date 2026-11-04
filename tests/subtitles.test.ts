import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CueEdge, cueAt, resizeCue, shiftCues, moveCue, parseCues, scriptCues, snapToCue, toSrt } from '../src/engine/subtitles.ts';
import { compileTimeline } from '../src/engine/timeline.ts';
import type { Project } from '../src/engine/types.ts';

const script = 'Every November, millions of Canadians pin a small red flower over their hearts. But why this flower?';

test('scriptCues splits narration into short lines spread over the clip', () => {
  const cues = scriptCues(script, 10000);
  assert.ok(cues.length >= 3);
  assert.equal(cues[0].start, 0);
  assert.equal(cues[cues.length - 1].end, 10000);
  assert.ok(cues.every((c) => c.text.length <= 42 && c.end > c.start));
  assert.ok(cues.every((c, i) => i === 0 || c.start === cues[i - 1].end), 'back to back');
  assert.equal(cues.map((c) => c.text).join(' '), script);
  assert.ok(cues.some((c) => c.text.endsWith('hearts.')), 'breaks after a sentence');
  assert.deepEqual(scriptCues('  ', 5000), []);
});

test('cueAt finds the line being spoken', () => {
  const cues = [{ start: 0, end: 1000, text: 'a' }, { start: 1500, end: 2000, text: 'b' }];
  assert.equal(cueAt(cues, 500)?.text, 'a');
  assert.equal(cueAt(cues, 1200), undefined);
  assert.equal(cueAt(cues, 1999)?.text, 'b');
});

test('moveCue shifts a line and keeps it inside the scene', () => {
  const cues = [{ start: 1000, end: 2000, text: 'a' }];
  assert.deepEqual(moveCue(cues, 0, 1550, 5000)[0], { start: 1600, end: 2600, text: 'a' });
  assert.deepEqual(moveCue(cues, 0, -500, 5000)[0], { start: 0, end: 1000, text: 'a' });
  assert.deepEqual(moveCue(cues, 0, 4800, 5000)[0], { start: 4000, end: 5000, text: 'a' });
});

test('parseCues rejects malformed captions', () => {
  assert.deepEqual(parseCues(undefined), []);
  assert.throws(() => parseCues([{ start: 'x', end: 1, text: 'a' }]));
  assert.throws(() => parseCues([{ start: 500, end: 100, text: 'a' }]));
  assert.throws(() => parseCues([{ start: 0, end: 100, text: 5 }]));
});

const project = (cc?: boolean): Project => ({ id: 'p', name: 'P', size: [400, 400], paper: 'plain', ...(cc === undefined ? {} : { cc }), scenes: [
  { duration: 3000, caption: '', elements: [], subtitles: [{ start: 0, end: 2000, text: 'Hello <there>' }] },
  { duration: 2000, caption: '', elements: [], subtitles: [{ start: 500, end: 1500, text: 'Second' }] },
] });

test('frames show the current caption line, escaped, unless turned off', () => {
  const t = compileTimeline(project());
  assert.ok(t.frame(1000).includes('Hello &lt;there&gt;'));
  assert.ok(!t.frame(2500).includes('Hello'));
  assert.ok(t.frame(4000).includes('Second'));
  assert.ok(!compileTimeline(project(false)).frame(1000).includes('Hello'));
});

test('toSrt lists every line with whole-video times', () => {
  assert.equal(toSrt(project()),
    '1\n00:00:00,000 --> 00:00:02,000\nHello <there>\n\n2\n00:00:03,500 --> 00:00:04,500\nSecond\n');
});

test('export keeps valid captions and rejects broken ones', async () => {
  const { exportProject } = await import('../server/media/validate.ts');
  assert.equal(exportProject(project()).scenes[0].subtitles?.[0].text, 'Hello <there>');
  const bad = project();
  bad.scenes[0].subtitles = [{ start: 900, end: 100, text: 'x' }];
  assert.throws(() => exportProject(bad), /caption/);
  assert.throws(() => exportProject({ ...project(), cc: 'yes' as unknown as boolean }), /caption/i);
});

test('captions take the scene caption\'s place when a scene has them', () => {
  const p = project();
  p.scenes[0].caption = 'Static caption';
  p.scenes[1].subtitles = [];
  p.scenes[1].caption = 'Kept caption';
  const t = compileTimeline(p);
  assert.ok(!t.frame(1000).includes('Static caption'), 'replaced while it has CC lines');
  assert.ok(!t.frame(2500).includes('Static caption'), 'also between lines');
  assert.ok(t.frame(4000).includes('Kept caption'), 'scenes without CC keep their caption');
  assert.ok(compileTimeline({ ...p, cc: false }).frame(1000).includes('Static caption'), 'CC off brings the caption back');
});

test('snapToCue pulls a time onto a nearby CC line start', () => {
  const cues = [{ start: 1000, end: 2000, text: 'a' }, { start: 4000, end: 5000, text: 'b' }];
  assert.equal(snapToCue(3900, cues, 200), 4000);
  assert.equal(snapToCue(3000, cues, 200), 3000, 'too far: unchanged');
  assert.equal(snapToCue(1100, [], 200), 1100);
});

test('shiftCues shows CC lines relative to when a component copy appears', () => {
  const cues = [{ start: 500, end: 900, text: 'before' }, { start: 3000, end: 4000, text: 'later' }, { start: 800, end: 1500, text: 'spans' }];
  assert.deepEqual(shiftCues(cues, 0), cues);
  assert.deepEqual(shiftCues(cues, 1000), [{ start: 2000, end: 3000, text: 'later' }, { start: 0, end: 500, text: 'spans' }],
    'lines over before the copy appears are dropped, a line under way starts at 0');
});

test('resizeCue moves one end of a line, keeping it valid and in the scene', () => {
  const cues = [{ start: 1000, end: 2000, text: 'a' }, { start: 3000, end: 4000, text: 'b' }];
  assert.deepEqual(resizeCue(cues, 0, CueEdge.Start, 640, 5000)[0], { start: 600, end: 2000, text: 'a' });
  assert.deepEqual(resizeCue(cues, 0, CueEdge.End, 2460, 5000)[0], { start: 1000, end: 2500, text: 'a' });
  assert.equal(resizeCue(cues, 0, CueEdge.Start, 1990, 5000)[0].start, 1800, 'keeps a short minimum length');
  assert.equal(resizeCue(cues, 1, CueEdge.End, 9000, 5000)[1].end, 5000, 'not past the scene end');
  assert.equal(resizeCue(cues, 0, CueEdge.Start, -50, 5000)[0].start, 0);
  assert.deepEqual(resizeCue(cues, 0, CueEdge.End, 2500, 5000)[1], cues[1], 'other lines unchanged');
});

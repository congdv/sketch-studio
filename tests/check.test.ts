import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectIssues } from '../src/engine/check.ts';
import type { Project, Scene } from '../src/engine/types.ts';

const anim = (start: number, duration: number) => ({ entrance: 'draw' as const, start, duration, motion: 'none' as const, amount: 3, period: 2400 });
const project = (scene: Partial<Scene>): Project => ({ id: 'p', name: 'P', size: [744, 860], paper: 'plain',
  scenes: [{ caption: '', duration: 8000, elements: [], ...scene }] });
// Per-scene issues only; whole-video checks have their own tests.
const sceneIssues = (p: Project, measure?: Parameters<typeof projectIssues>[2]) => projectIssues(p, [], measure).filter((i) => i.scene !== undefined);
const messages = (p: Project) => sceneIssues(p).map((i) => i.message).join(' | ');

test('a tidy scene has no issues', () => {
  const p = project({ caption: 'Short', narration: 'A few words here.',
    elements: [{ type: 'rect', x: 100, y: 100, w: 200, h: 150, animation: anim(0, 1000) }] });
  assert.deepEqual(sceneIssues(p), []);
});

test('shapes off the page or under the caption are flagged', () => {
  const p = project({ caption: 'A caption at the bottom', elements: [
    { type: 'rect', x: 700, y: 100, w: 200, h: 100 },
    { type: 'rect', x: 100, y: 780, w: 200, h: 60 },
  ] });
  const text = messages(p);
  assert.match(text, /off the page/);
  assert.match(text, /caption/);
});

test('hidden shapes are not checked for layout', () => {
  const p = project({ elements: [{ type: 'rect', x: 700, y: 100, w: 200, h: 100, hidden: true }] });
  assert.doesNotMatch(messages(p), /off the page/);
});

test('timing past the scene end and long narration are flagged', () => {
  const p = project({ duration: 4000, narration: Array(20).fill('word').join(' '),
    elements: [{ type: 'rect', x: 100, y: 100, w: 50, h: 50, animation: anim(3500, 1000) }] });
  const text = messages(p);
  assert.match(text, /after the scene ends/);
  assert.match(text, /narration/i);
});

test('components missing from the library and empty scenes are flagged', () => {
  const group = { type: 'group' as const, componentId: 'gone', id: 'gone', name: 'Map', size: [100, 100] as [number, number],
    x: 100, y: 100, scale: 1, rotation: 0, elements: [] };
  assert.match(messages(project({ elements: [group] })), /not in the library/);
  assert.match(messages(project({})), /no shapes/);
});

test('each issue says which scene and shape it is about', () => {
  const [issue] = sceneIssues(project({ elements: [{ type: 'rect', x: 900, y: 100, w: 20, h: 20 }] }));
  assert.equal(issue.scene, 1);
  assert.equal(issue.shape, 1);
});

test('text width comes from the measurer when given', () => {
  const p = project({ elements: [{ type: 'text', x: 600, y: 100, text: 'Wide words', size: 40 }] });
  assert.match(sceneIssues(p, () => 300).map((i) => i.message).join(), /off the page/);
  assert.equal(sceneIssues(p, () => 100).length, 0);
});

test('a component is judged by what it draws, not its whole canvas', () => {
  // A wide canvas with a small label in its left corner, placed near the right edge.
  const group = { type: 'group' as const, componentId: 'c', id: 'c', name: 'Label', size: [400, 40] as [number, number],
    x: 500, y: 100, scale: 1, rotation: 0, elements: [{ type: 'rect' as const, x: 0, y: 0, w: 100, h: 40 }] };
  const library = [{ id: 'c', name: 'Label', size: [400, 40] as [number, number], elements: group.elements }];
  assert.deepEqual(projectIssues(project({ elements: [group] }), library).filter((i) => i.scene !== undefined), []);
});

test('a scene that tells with text instead of showing is flagged', () => {
  const text = (t: string, y: number) => ({ type: 'text' as const, x: 60, y, text: t, size: 32 });
  const wordy = project({ elements: [text('Why the North is different', 120), text('Territories get power from Ottawa', 300),
    text('Provinces get power from the Constitution', 400), { type: 'rect', x: 100, y: 450, w: 100, h: 100 }] });
  assert.match(messages(wordy), /text/);

  // A title plus a few short labels on a drawing is fine.
  const visual = project({ elements: [text('Why the North?', 120), text('Ottawa', 300), text('Yukon', 400),
    { type: 'rect', x: 100, y: 450, w: 100, h: 100 }] });
  assert.doesNotMatch(messages(visual), /text/);
});

// A video of `n` scenes of `ms` each, with simple drawings, for whole-video checks.
const video = (n: number, ms: number, over: (i: number) => Partial<Scene> = () => ({})): Project => ({ id: 'v', name: 'V', size: [744, 860], paper: 'plain',
  scenes: Array.from({ length: n }, (_, i) => ({ caption: '', duration: ms, narration: 'Short words.',
    elements: [{ type: 'rect' as const, x: 100, y: 100, w: 50, h: 50, animation: anim(0, 500) }], ...over(i) })) });
const videoMessages = (p: Project) => projectIssues(p, []).filter((i) => i.scene === undefined).map((i) => i.message).join(' | ');

test('Shorts length: 50-90 s is fine, outside the range is flagged', () => {
  for (const duration of [50_000, 60_000, 75_000, 80_000, 90_000]) {
    const lengthIssues = projectIssues(video(1, duration), []).filter((issue) => issue.message.startsWith('video is'));
    assert.deepEqual(lengthIssues, [], `${duration}ms is within the range`);
  }
  assert.match(videoMessages(video(1, 49_999)), /aim for 50–90s/);
  assert.match(videoMessages(video(1, 90_001)), /aim for 50–90s/);
});

test('the hook: something on screen at once and a first sentence under 3 s', () => {
  const late = video(6, 10000, (i) => i === 0 ? { elements: [{ type: 'rect', x: 100, y: 100, w: 50, h: 50, animation: anim(1500, 500) }] } : {});
  assert.match(messages(late), /first drawing appears at 1\.5s/);
  const slow = video(6, 10000, (i) => i === 0 ? { narration: 'So today I want to talk with you about something rather interesting indeed. Next.' } : {});
  assert.match(messages(slow), /hook/);
});

test('engagement requests are optional regardless of timing', () => {
  assert.equal(videoMessages(video(6, 10000)), '');
  const early = video(6, 10000, (i) => i === 0 ? { narration: 'Subscribe now. Then more.' } : {});
  assert.equal(videoMessages(early), '');
  const later = video(6, 10000, (i) => i === 3 ? { narration: 'Subscribe and comment below.' } : {});
  assert.equal(videoMessages(later), '');
});

test('long landscape videos skip the Shorts length and hook rules', () => {
  const hook = 'Imagine waking up somewhere very cold and very dark tonight.';
  const scene = { caption: '', duration: 20000, narration: hook, elements: [{ type: 'rect' as const, x: 100, y: 100, w: 50, h: 50, animation: anim(0, 1000) }] };
  const long: Project = { id: 'p', name: 'P', size: [1280, 720], paper: 'plain', scenes: Array.from({ length: 20 }, () => ({ ...scene })) };
  const text = projectIssues(long, []).map((i) => i.message).join(' | ');
  assert.doesNotMatch(text, /aim for 50–90s/);
  assert.doesNotMatch(text, /hook/);
  const short: Project = { ...long, size: [744, 860] };
  assert.match(projectIssues(short, []).map((i) => i.message).join(' | '), /aim for 50–90s/);
});

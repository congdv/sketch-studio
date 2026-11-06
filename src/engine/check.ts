import type { DrawingComponent, Project, Scene, SceneElement } from './types.ts';
import { bounds, type Bounds } from './geometry.ts';
import { captionBox } from './caption.ts';
import { elementAnimations, sceneDuration } from './timeline.ts';
import { sceneParts } from './components.ts';
import { splitSentences } from './voice.ts';
import { elementEnd } from './animation.ts';

// Box around two boxes.
function join(a: Bounds, b: Bounds): Bounds {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

// Layout and timing problems in a project, for agents and `npm run studio -- check`.
// File-format errors are caught earlier by the parsers; these are things that
// load fine but look wrong in the video.

const WORDS_PER_SECOND = 2.5;
const MS_PER_SECOND = 1000;
// Shapes may poke a little past the edge (rough strokes, arrow heads).
const EDGE_SLACK = 4;
const DEFAULT_TEXT_SIZE = 32;
// YouTube Shorts playbook: 50-75 s, a hook in the first 3 s, and a
// like/subscribe/comment ask around 40 s.
const SHORT_MIN_MS = 50_000;
const SHORT_MAX_MS = 75_000;
const HOOK_MS = 3000;
const FIRST_VISUAL_MS = 500;
// Videos at least this long need the ask; it is looked for between CTA_FROM and CTA_TO.
const CTA_NEEDED_MS = 40_000;
const CTA_FROM_MS = 30_000;
const CTA_TO_MS = 55_000;
const CTA_WORDS = /\b(subscribe|comment)/i;

// Visual first: words of loose text a scene may show (a title plus short labels).
const MAX_SCREEN_WORDS = 12;
// Gaegu averages about 0.42 of the font size per character.
const TEXT_WIDTH = 0.45;

// Width of a line of text on the page. The CLI passes an exact measurer (the export renderer).
export type MeasureText = (text: string, size: number, weight: number) => number;
const estimate: MeasureText = (text, size) => text.length * size * TEXT_WIDTH;

// scene and shape are 1-based; no scene means the whole video.
export interface Issue { scene?: number; shape?: number; message: string }

const overlaps = (a: Bounds, b: Bounds) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// The caption shown at the bottom: the scene caption, or its longest CC line when CC replaces it.
function captionText(project: Project, scene: Scene): string {
  const cues = project.cc !== false ? scene.subtitles ?? [] : [];
  if (!cues.length) { return scene.caption; }
  return cues.reduce((long, c) => c.text.length > long.length ? c.text : long, '');
}

// What a shape really covers: text by its measured width, a component by the
// parts it draws (its canvas is often bigger), anything else by its geometry.
function boxOf(e: Scene['elements'][number], measure: MeasureText): Bounds {
  if (e.type === 'group') {
    const boxes = sceneParts([e]).map((part) => boxOf(part, measure));
    if (!boxes.length) { return bounds(e); }
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
  }
  if (e.type !== 'text') { return bounds(e); }
  const size = e.size ?? DEFAULT_TEXT_SIZE;
  return { ...bounds(e), w: measure(e.text, size, e.weight ?? 400) };
}

function sceneIssues(project: Project, scene: Scene, n: number, library: DrawingComponent[], measure: MeasureText): Issue[] {
  const issues: Issue[] = [];
  const [w, h] = project.size;
  const length = sceneDuration(scene);
  const text = captionText(project, scene);
  const caption = text ? captionBox(text, project.size, project.captionStyle) : null;
  const animations = elementAnimations(scene);

  if (!scene.elements.length && !scene.inherit) { issues.push({ scene: n, message: 'has no shapes' }); }

  // The hook: something on screen at once, and a first sentence said within 3 s.
  if (n === 1 && scene.elements.length) {
    const first = Math.min(...animations.map((a) => a.start));
    if (first > FIRST_VISUAL_MS) { issues.push({ scene: n, message: `first drawing appears at ${secs(first)}; show something in the first half second` }); }
    const hook = splitSentences(scene.narration ?? '')[0] ?? '';
    const hookMs = hook.split(/\s+/).filter(Boolean).length / WORDS_PER_SECOND * MS_PER_SECOND;
    if (hookMs > HOOK_MS) { issues.push({ scene: n, message: `the hook sentence takes about ${secs(hookMs)} to say; keep it under 3s` }); }
  }

  const count = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
  const onScreen = scene.elements.reduce((sum, e) => sum + (e.type === 'text' && !e.hidden ? count(e.text) : 0), 0);
  if (onScreen > MAX_SCREEN_WORDS) {
    issues.push({ scene: n, message: `shows ${onScreen} words of text; show it with a drawing or component and let the narration say it (${MAX_SCREEN_WORDS} or fewer)` });
  }

  const words = count(scene.narration ?? '');
  const spoken = words / WORDS_PER_SECOND * MS_PER_SECOND;
  if (!scene.audio && spoken > length) {
    issues.push({ scene: n, message: `narration needs about ${(spoken / MS_PER_SECOND).toFixed(1)}s but the scene is ${(length / MS_PER_SECOND).toFixed(1)}s` });
  }

  scene.elements.forEach((e, i) => {
    const shape = i + 1;
    const a = animations[i];
    if (a.start + a.duration > length) { issues.push({ scene: n, shape, message: 'finishes drawing after the scene ends' }); }
    else if (elementEnd(e, a) > length) { issues.push({ scene: n, shape, message: 'its exit, emphasis, move, morph or acting runs after the scene ends' }); }
    if (e.type === 'group' && !e.detached && !library.some((c) => c.id === e.componentId)) {
      issues.push({ scene: n, shape, message: `component "${e.name}" is not in the library` });
    }
    if (e.hidden) { return; }

    // A moving shape must stay on the page at both ends of its glide, and
    // a morphing one must also fit as the shape it turns into.
    const drawn = a.morph ? join(boxOf(e, measure), bounds(a.morph.to as SceneElement)) : boxOf(e, measure);
    const by = a.move?.by ?? [0, 0];
    const b = { x: Math.min(drawn.x, drawn.x + by[0]), y: Math.min(drawn.y, drawn.y + by[1]), w: drawn.w + Math.abs(by[0]), h: drawn.h + Math.abs(by[1]) };
    if (b.x < -EDGE_SLACK || b.y < -EDGE_SLACK || b.x + b.w > w + EDGE_SLACK || b.y + b.h > h + EDGE_SLACK) {
      issues.push({ scene: n, shape, message: 'goes off the page' });
    }
    if (caption && overlaps(b, caption)) { issues.push({ scene: n, shape, message: 'sits under the caption' }); }
  });
  return issues;
}

const secs = (ms: number) => `${(ms / MS_PER_SECOND).toFixed(1)}s`;

// Whole-video Shorts checks: length, and the like/subscribe/comment ask around 40 s.
function videoIssues(project: Project): Issue[] {
  const issues: Issue[] = [];
  const lengths = project.scenes.map(sceneDuration);
  const total = lengths.reduce((sum, ms) => sum + ms, 0);
  if (total < SHORT_MIN_MS || total > SHORT_MAX_MS) {
    issues.push({ message: `video is ${secs(total)}; Shorts that hold attention for 50–75s do best` });
  }

  let offset = 0;
  const asks = project.scenes.some((s, i) => {
    const start = offset;
    offset += lengths[i];
    return start < CTA_TO_MS && offset > CTA_FROM_MS && CTA_WORDS.test(s.narration ?? '');
  });
  if (total >= CTA_NEEDED_MS && !asks) {
    issues.push({ message: 'no "like, subscribe and comment" ask around 40s (between 30s and 55s)' });
  }
  return issues;
}

export function projectIssues(project: Project, library: DrawingComponent[], measure: MeasureText = estimate): Issue[] {
  return [...videoIssues(project), ...project.scenes.flatMap((scene, i) => sceneIssues(project, scene, i + 1, library, measure))];
}

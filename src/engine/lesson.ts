import { formatLimits, videoFormat } from './format.ts';
import type { DrawingComponent, ElementAnimation, Project, Scene, SceneElement } from './types.ts';
import { parseComponent, placeComponent } from './components.ts';
import { DEFAULT_ANIMATION, sceneDuration } from './timeline.ts';
import { EMPHASES, ENTRANCES, MOTIONS } from './animation.ts';

const LESSON_SIZE: [number, number] = [744, 860];
const MAX_SCENES = 12;
const MIN_SCENE_S = 3;
const MAX_SCENE_S = 60;
const MS_PER_SECOND = 1000;
const MAX_TEXT = 2000;
const MIN_ENTRANCE_MS = 100;
const MIN_SCALE = 0.1;
const MAX_SCALE = 4;

// Step 1 of an AI lesson: words only. Lengths are in seconds.
export interface ScriptScene { title: string; caption: string; narration: string; duration: number }
export interface LessonScript { name: string; scenes: ScriptScene[] }

function record(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) { throw new Error(`${name} must be an object`); }
  return value as Record<string, unknown>;
}

function text(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length > MAX_TEXT) { throw new Error(`${name} must be text`); }
  return value;
}

function scenes(value: unknown, max = MAX_SCENES): unknown[] {
  if (!Array.isArray(value) || !value.length || value.length > max) {
    throw new Error(`Lesson needs 1–${max} scenes`);
  }
  return value;
}

export function parseScript(value: unknown, maxScenes = MAX_SCENES): LessonScript {
  const s = record(value, 'Script');
  return {
    name: text(s.name, 'Name'),
    scenes: scenes(s.scenes, maxScenes).map((raw, i) => {
      const scene = record(raw, `Scene ${i + 1}`);
      const seconds = typeof scene.duration === 'number' && Number.isFinite(scene.duration) ? scene.duration : 0;
      return {
        title: text(scene.title, 'Scene title'),
        caption: text(scene.caption, 'Caption'),
        narration: text(scene.narration, 'Narration'),
        duration: Math.max(MIN_SCENE_S, Math.min(MAX_SCENE_S, Math.round(seconds * 10) / 10)),
      };
    }),
  };
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

const EMPHASIS_MS = 700;

// Agent timing is in seconds; keep the entrance inside the scene.
function timing(raw: Record<string, unknown>, sceneMs: number): ElementAnimation {
  const entrance = ENTRANCES.includes(raw.entrance as ElementAnimation['entrance']) ? raw.entrance as ElementAnimation['entrance'] : DEFAULT_ANIMATION.entrance;
  const motion = MOTIONS.includes(raw.motion as ElementAnimation['motion']) ? raw.motion as ElementAnimation['motion'] : 'none';
  const duration = Math.max(MIN_ENTRANCE_MS, Math.min(sceneMs, Math.round(num(raw.duration) * MS_PER_SECOND)));
  const start = Math.max(0, Math.min(sceneMs - duration, Math.round(num(raw.start) * MS_PER_SECOND)));
  // Optional one-off attention grab, kept inside the scene.
  const kind = EMPHASES.find((k) => k === raw.emphasis);
  const at = Math.max(0, Math.min(sceneMs - EMPHASIS_MS, Math.round(num(raw.emphasisAt) * MS_PER_SECOND)));
  return { ...DEFAULT_ANIMATION, entrance, start, duration, motion, ...(kind ? { emphasis: { kind, start: at, duration: EMPHASIS_MS } } : {}) };
}

// One drawn element: a primitive shape, or a library component placed by name.
//   { shape: { type: 'component', name: 'Poppy', x, y, scale }, entrance, start, duration, motion }
function element(raw: unknown, sceneMs: number, library: DrawingComponent[]): SceneElement {
  const item = record(raw, 'Element');
  const shape = record(item.shape, 'Shape');
  const animation = timing(item, sceneMs);
  if (shape.type !== 'component') {
    const [parsed] = parseComponent({ id: 'shape', name: 'shape', size: LESSON_SIZE, elements: [shape] }).elements;
    return { ...parsed, animation };
  }

  const name = text(shape.name, 'Component name');
  const c = library.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!c) { throw new Error(`No component named "${name}" in the library`); }
  const placed = placeComponent(c, [num(shape.x), num(shape.y)]);
  return { ...placed, scale: Math.max(MIN_SCALE, Math.min(MAX_SCALE, num(shape.scale) || 1)), animation };
}

// Step 2: the agent's drawings for the approved script, one list per scene.
export function parseSketch(script: LessonScript, sketch: unknown, library: DrawingComponent[] = []): SceneElement[][] {
  const drawn = scenes(record(sketch, 'Sketch').scenes);
  if (drawn.length !== script.scenes.length) {
    throw new Error(`Drawings must cover all ${script.scenes.length} scenes`);
  }

  return script.scenes.map((s, i) => {
    const items = record(drawn[i], `Scene ${i + 1}`).elements;
    if (!Array.isArray(items)) { throw new Error(`Scene ${i + 1} needs an elements array`); }
    return items.map((item) => element(item, Math.round(s.duration * MS_PER_SECOND), library));
  });
}

// The open project's words as a script (lengths in seconds).
export function scriptOf(project: Project): LessonScript {
  return { name: project.name, scenes: project.scenes.map((s, i) => ({
    title: s.title || `Scene ${i + 1}`, caption: s.caption, narration: s.narration ?? '',
    duration: Math.round(sceneDuration(s) / 100) / 10,
  })) };
}

// Put script words into the project, scene by scene. Drawings, audio and other
// settings of each kept scene stay; extra script scenes start empty.
export function applyScript(project: Project, script: LessonScript): Project {
  return { ...project, scenes: script.scenes.map((s, i) => ({
    ...(project.scenes[i] ?? { elements: [] }),
    title: s.title, caption: s.caption, narration: s.narration, duration: Math.round(s.duration * MS_PER_SECOND),
  })) };
}

// Replace each scene's drawings. Words stay as they are.
export function applySketch(project: Project, drawings: SceneElement[][]): Project {
  if (drawings.length !== project.scenes.length) {
    throw new Error(`Drawings cover ${drawings.length} scenes but the project has ${project.scenes.length}. Sketch again.`);
  }
  return { ...project, scenes: project.scenes.map((s, i) => ({ ...s, elements: drawings[i] })) };
}

// Add one scene at a position (0 = first). Other scenes stay as they are.
export function insertScene(project: Project, at: number, words: ScriptScene, elements: SceneElement[] = []): Project {
  const scene: Scene = { title: words.title, caption: words.caption, narration: words.narration,
    duration: Math.round(words.duration * MS_PER_SECOND), elements };
  return { ...project, scenes: [...project.scenes.slice(0, at), scene, ...project.scenes.slice(at)] };
}

// "+" in the timeline: a blank scene at the end. Keeping the last scene's drawing is opt-in.
export function addBlankScene(project: Project): Project {
  return { ...project, scenes: [...project.scenes, { caption: 'New scene', elements: [] }] };
}

// Delete one scene. A project always keeps at least one.
export function removeScene(project: Project, index: number): Project {
  if (project.scenes.length < 2) { throw new Error("Can't delete the last scene"); }
  return { ...project, scenes: project.scenes.filter((_, i) => i !== index) };
}

// A chat reply combines the script and drawings in one document. Never trust a supplied project ID.
export function parseChatDraft(source: string, library: DrawingComponent[] = []): Project {
  let value: unknown;
  try {
    value = JSON.parse(source.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''));
  } catch { throw new Error('Paste the complete JSON reply without commentary.'); }
  const script = parseScript(value);
  if (!script.name.trim()) { throw new Error('Give the project a name.'); }
  const raw = (value as { scenes: Record<string, unknown>[] }).scenes;
  for (const [i, s] of raw.entries()) {
    if (!Array.isArray(s.elements) || !s.elements.length || s.elements.length > 200) {
      throw new Error(`Scene ${i + 1} needs 1–200 elements.`);
    }
  }
  const drawings = parseSketch(script, value, library);
  const base: Project = { id: crypto.randomUUID(), name: script.name, size: [...LESSON_SIZE], scenes: [] };
  const project = applySketch(applyScript(base, script), drawings);
  const limits = formatLimits(videoFormat(project.size));
  if (project.scenes.reduce((sum, s) => sum + sceneDuration(s), 0) > limits.maxDuration) {
    throw new Error('Keep the draft within 180 seconds.');
  }
  const parts = drawings.flat().reduce((n, e) => n + (e.type === 'group' ? e.elements.length : 1), 0);
  if (parts > limits.maxParts) { throw new Error(`Use at most ${limits.maxParts} drawing parts.`); }
  return project;
}

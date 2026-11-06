import type { MorphShape, Scene, SceneElement } from './types.ts';
import { canMorph } from './outline.ts';
import { elementAnimations } from './timeline.ts';

export { canMorph, morphOutline, outline } from './outline.ts';

// Morph: one drawing turns into another. Pick shape A then shape B:
//   A draws in ── at B's start A bends into B's outline ── B stays.
// B is folded into A (A.animation.morph.to), so the scene ends with one shape.

const MORPH_MS = 1200;

// Shape without its own timing or editor flags, to store as a morph target.
function target(e: SceneElement): MorphShape {
  if (!canMorph(e)) { throw new Error(`A ${e.type} can't be a morph target`); }
  const { animation: _a, hidden: _h, group: _g, ...shape } = e;
  return shape as MorphShape;
}

export function morphInto(scene: Scene, from: number, into: number): Scene {
  const source = scene.elements[from];
  const animations = elementAnimations(scene);
  const a = animations[from];
  const start = Math.max(a.start + a.duration, animations[into].start);
  const morph = { to: target(scene.elements[into]), start, duration: MORPH_MS };
  const elements = scene.elements.map((e, i) => i === from ? { ...source, animation: { ...a, morph } } as SceneElement : e);
  return { ...scene, elements: elements.filter((_, i) => i !== into) };
}

// Undo a morph: the target comes back as its own shape, appearing when the morph began.
export function splitMorph(scene: Scene, index: number): Scene {
  const e = scene.elements[index];
  const m = e.animation?.morph;
  if (!m) { return scene; }
  const { morph: _m, ...animation } = e.animation!;
  const back = { ...m.to, animation: { ...animation, start: m.start, exit: undefined, exitStart: undefined, exitDuration: undefined } } as SceneElement;
  return { ...scene, elements: [...scene.elements.map((x, i) => i === index ? { ...e, animation } as SceneElement : x), back] };
}

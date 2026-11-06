import type { Scene, SceneElement } from './types.ts';
import { elementAnimations, sceneDuration } from './timeline.ts';
import { moveElement } from './geometry.ts';
import { sceneParts } from './components.ts';
import { offsetElement } from './animation.ts';

// Copy and paste shapes between scenes and projects (Cmd/Ctrl+C, Cmd/Ctrl+V).
//   copy:  the picked shapes, in scene order, each with the timing it really had
//   paste: same place (or nudged in the same scene), drawn after what's there, gaps kept

// Picked shapes as standalone copies. Shapes timed by array order get their real start written in.
export function copyElements(scene: Scene, indexes: number[]): SceneElement[] {
  const animations = elementAnimations(scene);
  return [...new Set(indexes)].sort((a, b) => a - b)
    .map((i) => ({ ...structuredClone(scene.elements[i]), animation: { ...animations[i] } }));
}

// offset: nudge (px) so a paste into the same scene doesn't sit exactly on the original.
// intoComponent: the component editor can't hold components, so they come in as their parts.
export function pasteElements(scene: Scene, items: SceneElement[], { offset, intoComponent }: { offset: number; intoComponent: boolean }):
  { scene: Scene; indexes: number[] } {
  const copies = structuredClone(items);
  const pieces = (intoComponent ? sceneParts(copies) : copies).map((e) => offset ? moveElement(e, offset, offset) : e);

  // Start right after the last shape already in the scene, keeping the copied gaps.
  const after = Math.max(0, ...elementAnimations(scene).map((a) => a.start + a.duration));
  const first = Math.min(...pieces.map((e) => e.animation?.start ?? Infinity));
  const length = sceneDuration({ ...scene, elements: [...scene.elements, ...pieces] });
  const timed = pieces.map((e) => {
    if (!e.animation) { return e; }
    const start = Math.max(0, Math.min(length - e.animation.duration, e.animation.start - first + after));
    return offsetElement(e, e.animation, start - e.animation.start);
  });

  return {
    scene: { ...scene, elements: [...scene.elements, ...timed] },
    indexes: timed.map((_, k) => scene.elements.length + k),
  };
}

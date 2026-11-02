import type { ElementAnimation, Project, SceneElement } from './types.ts';
import { bounds, moveElement } from './geometry.ts';
import { compileTimeline } from './timeline.ts';

const PADDING = 20;
const MIN_SIDE = 60;
const HOLD_MS = 700;

// One-shape timeline for the animation panel. The shape is moved to the top-left
// and the start offset dropped, so the preview is small and begins immediately.
export function previewTimeline(element: SceneElement, animation: ElementAnimation) {
  const box = bounds(element);
  const moved = moveElement(element, PADDING - box.x, PADDING - box.y);
  const duration = animation.duration + (animation.motion === 'none' ? 0 : animation.period) + HOLD_MS;

  const project: Project = {
    id: 'preview', name: 'preview', paper: 'plain',
    size: [Math.max(MIN_SIDE, box.w + PADDING * 2), Math.max(MIN_SIDE, box.h + PADDING * 2)],
    scenes: [{ duration, caption: '', elements: [{ ...moved, animation: { ...animation, start: 0 } } as SceneElement] }],
  };
  return { timeline: compileTimeline(project), duration };
}

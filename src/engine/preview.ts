import type { DrawingComponent, ElementAnimation, Project, SceneElement } from './types.ts';
import { bounds, moveElement } from './geometry.ts';
import { compileTimeline, DEFAULT_ANIMATION } from './timeline.ts';
import { placeComponent } from './components.ts';

const PADDING = 20;
const MIN_SIDE = 60;
const HOLD_MS = 700;
const PART_MS = 300;
const MIN_ENTRANCE_MS = 1000;

// One-shape timeline for the animation panel. The shape is moved to the top-left
// and the start offset dropped, so the preview is small and begins immediately.
export function previewTimeline(element: SceneElement, animation: ElementAnimation) {
  const box = bounds(element);
  const moved = moveElement(element, PADDING - box.x, PADDING - box.y);
  // Exit times are scene times too, so shift them with the start.
  const leaving = animation.exit && animation.exit !== 'none' && animation.exitStart !== undefined;
  const exitStart = leaving ? animation.exitStart! - animation.start : undefined;
  const duration = leaving ? exitStart! + (animation.exitDuration ?? 0) + HOLD_MS
    : animation.duration + (animation.motion === 'none' ? 0 : animation.period) + HOLD_MS;

  const project: Project = {
    id: 'preview', name: 'preview', paper: 'plain',
    size: [Math.max(MIN_SIDE, box.w + PADDING * 2), Math.max(MIN_SIDE, box.h + PADDING * 2)],
    scenes: [{ duration, caption: '', elements: [{ ...moved, animation: { ...animation, start: 0, ...(leaving ? { exitStart } : {}) } } as SceneElement] }],
  };
  return { timeline: compileTimeline(project), duration };
}

// Whole-component playback for the component editor, on the component's own canvas.
// Uses its motion setting, or else a length that lets every part play in full.
// Entrance used when the component has no motion setting: long enough for every part.
export function componentEntrance(c: DrawingComponent): ElementAnimation {
  const span = Math.max(0, ...c.elements.map((e) => e.animation ? e.animation.start + e.animation.duration : 0));
  return { ...DEFAULT_ANIMATION, duration: Math.max(MIN_ENTRANCE_MS, span, c.elements.length * PART_MS) };
}

export function componentPreview(c: DrawingComponent, animation = c.animation) {
  const entrance = animation ?? componentEntrance(c);
  const duration = entrance.duration + (entrance.motion === 'none' ? 0 : entrance.period) + HOLD_MS;

  const project: Project = {
    id: 'component-preview', name: c.name, size: c.size,
    scenes: [{ duration, caption: '', elements: [{ ...placeComponent(c, [0, 0]), animation: { ...entrance, start: 0 } }] }],
  };
  return { timeline: compileTimeline(project), duration };
}

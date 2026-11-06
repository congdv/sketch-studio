import type { ElementAnimation, Point, Scene, ShapeElement } from './types.ts';
import { bounds } from './geometry.ts';
import { DEFAULT_ANIMATION, elementAnimations, sceneDuration } from './timeline.ts';

// "Circle it" / "Underline": a hand-drawn mark around a shape, drawn in right
// after the shape appears, to point the viewer at it.
//   circle:    ( shape )        underline:  shape
//                                          ~~~~~~~

export const HighlightKind = { Circle: 'circle', Underline: 'underline' } as const;
export type HighlightKind = typeof HighlightKind[keyof typeof HighlightKind];

const MARK_COLOR = 'red';
const MARK_WIDTH = 3;
const MARK_DRAW_MS = 600;
const CIRCLE_GROWTH = 1.25;
const CIRCLE_PAD = 20;
const UNDERLINE_GAP = 10;
const UNDERLINE_OVERHANG = 6;
const UNDERLINE_WAVE = 3;
const UNDERLINE_STEPS = 6;

// The mark for scene element `index`, timed to start as that element finishes drawing.
export function highlightFor(scene: Scene, index: number, kind: HighlightKind): ShapeElement {
  const b = bounds(scene.elements[index]);
  const shown = elementAnimations(scene)[index];
  const latest = Math.max(0, sceneDuration(scene) - MARK_DRAW_MS);
  const animation: ElementAnimation = { ...DEFAULT_ANIMATION, start: Math.min(latest, shown.start + shown.duration), duration: MARK_DRAW_MS };
  const style = { stroke: MARK_COLOR, width: MARK_WIDTH, fill: 'none', animation };

  if (kind === HighlightKind.Circle) {
    return { type: 'ellipse', cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: b.w * CIRCLE_GROWTH + CIRCLE_PAD, h: b.h * CIRCLE_GROWTH + CIRCLE_PAD, ...style };
  }

  // A slightly wavy pen line under the shape.
  const y = b.y + b.h + UNDERLINE_GAP;
  const x0 = b.x - UNDERLINE_OVERHANG;
  const span = b.w + UNDERLINE_OVERHANG * 2;
  const points: Point[] = Array.from({ length: UNDERLINE_STEPS + 1 }, (_, i) =>
    [x0 + span * i / UNDERLINE_STEPS, y + (i % 2 ? UNDERLINE_WAVE : -UNDERLINE_WAVE) * (i > 0 && i < UNDERLINE_STEPS ? 1 : 0)]);
  return { type: 'path', points, ...style };
}

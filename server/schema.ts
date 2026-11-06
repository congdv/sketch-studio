import { EMPHASES, ENTRANCES, MOTIONS } from '../src/engine/animation.ts';

const num = { type: 'number' };
const str = { type: 'string' };
const point = { type: 'array', items: num, minItems: 2, maxItems: 2 };
const style = { stroke: str, fill: str, width: num, rough: num };
const object = (properties: Record<string, unknown>) => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
});
const shape = (type: string, geometry: Record<string, unknown>) => object({
  type: { type: 'string', const: type }, ...style, ...geometry,
});

const ELEMENTS = { type: 'array', maxItems: 200, items: { anyOf: [
    shape('rect', { x: num, y: num, w: num, h: num }),
    shape('ellipse', { cx: num, cy: num, w: num, h: num }),
    shape('line', { x1: num, y1: num, x2: num, y2: num }),
    shape('arrow', { from: point, to: point }),
    shape('polygon', { points: { type: 'array', items: point, minItems: 3, maxItems: 200 } }),
    shape('path', { points: { type: 'array', items: point, minItems: 2, maxItems: 200 } }),
    object({ type: { type: 'string', const: 'text' }, x: num, y: num, text: str, size: num, weight: num, color: str }),
] } };

export const COMPONENT_SCHEMA = object({ name: str, size: point, elements: ELEMENTS });

// Step 1: the lesson script, words only (duration in seconds).
export const SCRIPT_SCHEMA = object({
  name: str,
  scenes: { type: 'array', minItems: 1, maxItems: 12, items: object({ title: str, caption: str, narration: str, duration: num }) },
});

// One new scene in the middle of a video, words only (duration in seconds).
export const SCENE_SCHEMA = object({ title: str, caption: str, narration: str, duration: num });

const ENTRANCE = { type: 'string', enum: ENTRANCES };
const MOTION = { type: 'string', enum: MOTIONS };
const EMPHASIS = { type: 'string', enum: ['none', ...EMPHASES] };

// Step 2: drawings for an approved script, one entry per scene. Each element
// carries its timing in seconds. Library components are offered by exact name.
export function sketchSchema(componentNames: string[]) {
  const shapes = [...ELEMENTS.items.anyOf];
  if (componentNames.length) {
    shapes.push(object({ type: { type: 'string', const: 'component' }, name: { type: 'string', enum: componentNames }, x: num, y: num, scale: num }));
  }
  const element = object({ shape: { anyOf: shapes }, entrance: ENTRANCE, start: num, duration: num, motion: MOTION, emphasis: EMPHASIS, emphasisAt: num });
  return object({
    scenes: { type: 'array', minItems: 1, maxItems: 12, items: object({ elements: { type: 'array', maxItems: 200, items: element } }) },
  });
}

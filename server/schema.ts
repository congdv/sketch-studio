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

export const COMPONENT_SCHEMA = object({
  name: str,
  size: point,
  elements: { type: 'array', maxItems: 200, items: { anyOf: [
    shape('rect', { x: num, y: num, w: num, h: num }),
    shape('ellipse', { cx: num, cy: num, w: num, h: num }),
    shape('line', { x1: num, y1: num, x2: num, y2: num }),
    shape('arrow', { from: point, to: point }),
    shape('polygon', { points: { type: 'array', items: point, minItems: 3, maxItems: 200 } }),
    shape('path', { points: { type: 'array', items: point, minItems: 2, maxItems: 200 } }),
    object({ type: { type: 'string', const: 'text' }, x: num, y: num, text: str, size: num, weight: num, color: str }),
  ] } },
});

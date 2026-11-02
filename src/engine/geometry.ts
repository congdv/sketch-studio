import type { Point, SceneElement } from './types.ts';

export interface Bounds { x: number; y: number; w: number; h: number }

export function moveElement(e: SceneElement, dx: number, dy: number): SceneElement {
  const shift = ([x, y]: Point): Point => [x + dx, y + dy];
  switch (e.type) {
    case 'rect':
    case 'group':
    case 'text': return { ...e, x: e.x + dx, y: e.y + dy };
    case 'ellipse': return { ...e, cx: e.cx + dx, cy: e.cy + dy };
    case 'line': return { ...e, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy };
    case 'arrow': return { ...e, from: shift(e.from), to: shift(e.to) };
    case 'polygon':
    case 'path': return { ...e, points: e.points.map(shift) };
  }
}

export function bounds(e: SceneElement): Bounds {
  switch (e.type) {
    case 'group': {
      const angle = e.rotation * Math.PI / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const [w, h] = e.size.map((value) => value * e.scale);
      const corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) =>
        [e.x + x * cos - y * sin, e.y + x * sin + y * cos]);
      const xs = corners.map(([x]) => x);
      const ys = corners.map(([, y]) => y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
    case 'rect': return { x: e.x, y: e.y, w: e.w, h: e.h };
    case 'ellipse': return { x: e.cx - e.w / 2, y: e.cy - e.h / 2, w: e.w, h: e.h };
    case 'text': {
      const size = e.size ?? 32;
      return { x: e.x, y: e.y - size, w: Math.max(size, e.text.length * size * 0.6), h: size * 1.2 };
    }
    default: {
      const points = e.type === 'line' ? [[e.x1, e.y1], [e.x2, e.y2]]
        : e.type === 'arrow' ? [e.from, e.to] : e.points;
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
  }
}

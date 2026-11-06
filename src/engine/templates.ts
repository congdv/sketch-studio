import type { ElementType, FigureEl, SceneElement } from "./types";

export const TEMPLATES: Record<ElementType, SceneElement> = {
  rect: { type: "rect", x: 100, y: 100, w: 120, h: 80, stroke: "blue", fill: "lightBlue" },
  ellipse: { type: "ellipse", cx: 200, cy: 200, w: 120, h: 80, stroke: "green", fill: "none" },
  polygon: { type: "polygon", points: [[100, 100], [200, 100], [150, 180]], stroke: "outline", fill: "body" },
  line: { type: "line", x1: 100, y1: 100, x2: 300, y2: 100, stroke: "ink" },
  arrow: { type: "arrow", from: [200, 200], to: [200, 320], stroke: "blue" },
  path: { type: "path", points: [[100, 100], [140, 140], [180, 100]], stroke: "ink" },
  text: { type: "text", x: 100, y: 100, text: "Label", size: 32, color: "ink" },
};

// Stick figure: scenes only (components can't hold figures).
export const FIGURE_TEMPLATE: FigureEl = { type: "figure", x: 200, y: 420, height: 180, stroke: "ink", actions: [] };

import type { Options } from "roughjs/bin/core";
import type { RoughSVG } from "roughjs/bin/svg";
import { NO_COLOR, PALETTE, resolveColor } from "./palette";
import { fillOptions } from "./hatch";
import { inkStroke, Pen, penOptions } from "./ink";
import type { ArrowEl, FigureEl, SceneElement, TextEl } from "./types";
import { figureSkeleton } from "./figure";

const SVG_NS = "http://www.w3.org/2000/svg";
const DEFAULT_WIDTH = 3;
const DEFAULT_ROUGH = 1.2;
const DEFAULT_TEXT_SIZE = 32;
const ARROW_HEAD = 22;
const ARROW_SPREAD = Math.PI / 7;

type Styled = Exclude<Extract<SceneElement, { stroke?: string }>, FigureEl>;

export function svgEl(tag: string, attrs: Record<string, string | number> = {}): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
  return el;
}

export function textNode(
  x: number,
  y: number,
  str: string,
  size: number,
  fill: string,
  weight = 400,
  anchor = "start",
): SVGElement {
  const t = svgEl("text", { x, y, "font-size": size, "font-weight": weight, fill, "text-anchor": anchor });
  t.textContent = str;
  return t;
}

function roughOpts(e: Styled): Options {
  const fill = resolveColor(e.fill);
  const hasFill = fill !== NO_COLOR;
  return {
    stroke: resolveColor(e.stroke, PALETTE.ink),
    strokeWidth: e.width ?? DEFAULT_WIDTH,
    roughness: e.rough ?? DEFAULT_ROUGH,
    ...penOptions(e.pen),
    ...(hasFill ? { fill, ...fillOptions(e) } : {}),
  };
}

// Ink shapes: swap the rough line for a finished brush stroke. rough.js puts
// the line last in its group, after any fill.
const EDITOR_INK_SEED = 1;
function inked(node: SVGElement, e: Styled): SVGElement {
  const color = resolveColor(e.stroke, PALETTE.ink);
  const line = node.lastElementChild;
  if (e.pen !== Pen.Ink || color === NO_COLOR || !line) { return node; }

  const d = inkStroke(line.getAttribute("d") ?? "", e.width ?? DEFAULT_WIDTH, EDITOR_INK_SEED)(1);
  line.replaceWith(svgEl("path", { d, fill: color }));
  return node;
}

function arrow(rc: RoughSVG, e: ArrowEl): SVGElement {
  const [x1, y1] = e.from;
  const [x2, y2] = e.to;
  const opts = roughOpts(e);
  const g = svgEl("g");
  g.appendChild(inked(rc.line(x1, y1, x2, y2, opts), e));

  // Head: two strokes angled back from the tip.
  const angle = Math.atan2(y2 - y1, x2 - x1);
  [angle + Math.PI - ARROW_SPREAD, angle + Math.PI + ARROW_SPREAD].forEach((a) => {
    g.appendChild(inked(rc.line(x2, y2, x2 + ARROW_HEAD * Math.cos(a), y2 + ARROW_HEAD * Math.sin(a), opts), e));
  });
  return g;
}

// Editor view of a stick figure: standing, before any action.
const FIGURE_REST_MS = -1;
function figure(rc: RoughSVG, e: FigureEl): SVGElement {
  const opts: Options = { stroke: resolveColor(e.stroke, PALETTE.ink), strokeWidth: e.width ?? DEFAULT_WIDTH, roughness: e.rough ?? DEFAULT_ROUGH };
  const s = figureSkeleton(e, FIGURE_REST_MS);
  const g = svgEl("g");
  g.appendChild(rc.ellipse(s.head.cx, s.head.cy, s.head.r * 2, s.head.r * 2, opts));
  [s.torso, ...s.limbs].forEach((points) => g.appendChild(rc.linearPath(points, opts)));
  return g;
}

function label(e: TextEl): SVGElement {
  return textNode(e.x, e.y, e.text, e.size ?? DEFAULT_TEXT_SIZE, resolveColor(e.color, PALETTE.ink), e.weight);
}

// Returns null for unknown types: user JSON may be wrong.
export function buildElement(rc: RoughSVG, e: SceneElement): SVGElement | null {
  switch (e.type) {
    case 'group': {
      const g = svgEl('g', { transform: `translate(${e.x} ${e.y}) rotate(${e.rotation}) scale(${e.scale})` });
      e.elements.forEach((child) => {
        const node = buildElement(rc, child);
        if (node) { g.appendChild(node); }
      });
      return g;
    }
    case "rect":
      return inked(rc.rectangle(e.x, e.y, e.w, e.h, roughOpts(e)), e);
    case "ellipse":
      return inked(rc.ellipse(e.cx, e.cy, e.w, e.h, roughOpts(e)), e);
    case "polygon":
      return inked(rc.polygon(e.points, roughOpts(e)), e);
    case "line":
      return inked(rc.line(e.x1, e.y1, e.x2, e.y2, roughOpts(e)), e);
    case "path":
      return inked(rc.linearPath(e.points, roughOpts(e)), e);
    case "arrow":
      return arrow(rc, e);
    case "text":
      return label(e);
    case "figure":
      return figure(rc, e);
    default:
      return null;
  }
}

import { compileTimeline, DEFAULT_ANIMATION, FrameText } from './timeline.ts';
import type { MeasureText } from './check.ts';
import type { Project, ShapeElement } from './types.ts';

// YouTube Shorts thumbnail: a big title over one moment of a scene. Title,
// underline and border are drawn by the same rough.js renderer as the video.
//
//   ┌──────────────┐
//   │  WHY TWO     │  title, 1–3 lines, as big as fits
//   │  LANGUAGES?  │
//   │   ~~~~~~~~   │  red rough underline
//   │ ╭──────────╮ │
//   │ │ drawing  │ │  scene frame without caption or CC, rough border
//   │ ╰──────────╯ │
//   └──────────────┘

export const THUMB_SIZE: [number, number] = [1080, 1920];

const BOLD = 700;
const SIDE = 60;
// Home and Subscriptions show a centre 4:5 crop; the title starts inside it.
const CROP_TOP = (THUMB_SIZE[1] - THUMB_SIZE[0] * 5 / 4) / 2;
const TOP = CROP_TOP + 20;
// Bottom room kept clear of YouTube's overlays.
const BOTTOM = 120;
const GAP = 60;
const UNDERLINE = { offset: 10, span: 0.8, width: 10, wobble: 6 };
const BORDER = { pad: 10, width: 4 };
// Rougher than scene shapes: long thumbnail lines look ruled at the video's 1.2.
const ROUGHNESS = 2.5;
const FOCUS_CLIP = 'thumb-focus';
const STILL = { ...DEFAULT_ANIMATION, entrance: 'none' as const };
const MAX_FONT = 170;
const MAX_LINES = 3;
const LINE_HEIGHT = 1.05;
const BASELINE = 0.85;
const PROBE = 100;
// "Why Two|Languages?" breaks after "Two".
const BREAK = '|';

interface Box { x: number; y: number; w: number; h: number }
// focus: region of the page to show, in project coordinates (default: all of it).
export interface ThumbnailSpec { scene: number; at: number; title: string; focus?: Box }
export interface TitleLayout { lines: string[]; font: number; margin: number }

// Every way to cut words into `count` lines, in order.
function splits(words: string[], count: number): string[][] {
  if (count === 1) { return [[words.join(' ')]]; }
  const out: string[][] = [];
  for (let i = 1; i <= words.length - count + 1; i++) {
    for (const rest of splits(words.slice(i), count - 1)) { out.push([words.slice(0, i).join(' '), ...rest]); }
  }
  return out;
}

// Biggest font at which every line fits the width.
function fitFont(lines: string[], measure: MeasureText): number {
  const widest = Math.max(...lines.map((l) => measure(l, PROBE, BOLD))) / PROBE;
  return Math.min(MAX_FONT, Math.floor((THUMB_SIZE[0] - 2 * SIDE) / widest));
}

// Line breaks and size that make the title biggest.
export function titleLayout(title: string, measure: MeasureText): TitleLayout {
  if (title.includes(BREAK)) {
    const lines = title.split(BREAK).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) { throw new Error('Title has no words'); }
    return { lines, font: fitFont(lines, measure), margin: SIDE };
  }

  const words = title.trim().split(/\s+/);
  let best: TitleLayout = { lines: [words.join(' ')], font: 0, margin: SIDE };
  for (let count = 1; count <= Math.min(MAX_LINES, words.length); count++) {
    for (const lines of splits(words, count)) {
      const font = fitFont(lines, measure);
      if (font > best.font) { best = { lines, font, margin: SIDE }; }
    }
  }
  return best;
}

// Title lines, red underline and drawing border as scene shapes.
function decoration(title: TitleLayout, top: number, drawing: Box, measure: MeasureText): ShapeElement[] {
  const { lines, font } = title;
  const step = font * LINE_HEIGHT;
  const cx = THUMB_SIZE[0] / 2;
  const texts: ShapeElement[] = lines.map((text, i) => ({
    type: 'text', text, size: font, weight: BOLD, color: 'ink', animation: STILL,
    x: Math.round(cx - measure(text, font, BOLD) / 2), y: Math.round(top + i * step + font * BASELINE),
  }));

  // Slightly bent underline under the widest line, like a marker swipe.
  const half = Math.max(...lines.map((l) => measure(l, font, BOLD))) * UNDERLINE.span / 2;
  const y = Math.round(top + lines.length * step + UNDERLINE.offset);
  const underline: ShapeElement = {
    type: 'path', points: [[cx - half, y + UNDERLINE.wobble], [cx, y], [cx + half, y + UNDERLINE.wobble / 2]],
    stroke: 'red', width: UNDERLINE.width, rough: ROUGHNESS, animation: STILL,
  };

  const border: ShapeElement = {
    type: 'rect', x: drawing.x - BORDER.pad, y: drawing.y - BORDER.pad, w: drawing.w + 2 * BORDER.pad, h: drawing.h + 2 * BORDER.pad,
    stroke: 'ink', width: BORDER.width, rough: ROUGHNESS, animation: STILL,
  };
  return [...texts, underline, border];
}

export function thumbnailSvg(project: Project, spec: ThumbnailSpec, measure: MeasureText): string {
  const [w, h] = THUMB_SIZE;
  const title = titleLayout(spec.title, measure);
  const titleH = title.lines.length * title.font * LINE_HEIGHT;

  // Drawing fills what's left inside the side margins, keeping the focus shape.
  const focus = spec.focus ?? { x: 0, y: 0, w: project.size[0], h: project.size[1] };
  const room = h - TOP - BOTTOM - titleH - GAP;
  const aspect = focus.w / focus.h;
  const drawW = Math.round(Math.min(w - 2 * SIDE, room * aspect));
  const drawH = Math.round(drawW / aspect);

  // Title and drawing as one block, centred between the overlay margins.
  const top = TOP + Math.max(0, room - drawH) / 2;
  const box = { x: Math.round((w - drawW) / 2), y: Math.round(top + titleH + GAP), w: drawW, h: drawH };

  // Paper, title and border: a one-scene page drawn by the video renderer.
  const page: Project = {
    id: 'thumbnail', name: project.name, paper: 'plain', size: THUMB_SIZE,
    scenes: [{ duration: 1, caption: '', elements: decoration(title, top, box, measure) }],
  };
  const background = compileTimeline(page).frame(0);

  // Whole page scaled so the focus fills the box, then clipped to it.
  const scale = drawW / focus.w;
  const timeline = compileTimeline(project);
  const entry = timeline.scenes[spec.scene];
  const time = entry.offset + Math.min(spec.at, entry.duration - 1);
  const frame = timeline.frame(time, project.size[0], project.size[1], FrameText.None);
  const drawing = `<clipPath id="${FOCUS_CLIP}"><rect width="${drawW}" height="${drawH}"/></clipPath>`
    + `<g transform="translate(${box.x},${box.y})" clip-path="url(#${FOCUS_CLIP})">`
    + `<g transform="scale(${scale}) translate(${-focus.x},${-focus.y})">${frame}</g></g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${background}${drawing}</svg>`;
}

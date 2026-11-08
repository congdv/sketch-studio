import { compileTimeline, FrameText } from './timeline.ts';
import type { MeasureText } from './check.ts';
import type { Project } from './types.ts';

// YouTube Shorts thumbnail: a big title over one moment of a scene.
//
//   ┌──────────────┐
//   │  WHY TWO     │  title, 1–3 lines, as big as fits
//   │  LANGUAGES?  │
//   │ ┌──────────┐ │
//   │ │ drawing  │ │  scene frame without caption or CC
//   │ └──────────┘ │
//   └──────────────┘

export const THUMB_SIZE: [number, number] = [1080, 1920];

const PAPER = '#f8f5ea';
const INK = '#222';
const BOLD = 700;
const SIDE = 60;
// Home and Subscriptions show a centre 4:5 crop; the title starts inside it.
const CROP_TOP = (THUMB_SIZE[1] - THUMB_SIZE[0] * 5 / 4) / 2;
const TOP = CROP_TOP + 20;
// Bottom room kept clear of YouTube's overlays.
const BOTTOM = 120;
const GAP = 30;
const MAX_FONT = 170;
const MAX_LINES = 3;
const LINE_HEIGHT = 1.05;
const BASELINE = 0.85;
const PROBE = 100;
// "Why Two|Languages?" breaks after "Two".
const BREAK = '|';

export interface ThumbnailSpec { scene: number; at: number; title: string }
export interface TitleLayout { lines: string[]; font: number; margin: number }

const escape = (v: string) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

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

export function thumbnailSvg(project: Project, spec: ThumbnailSpec, measure: MeasureText): string {
  const [w, h] = THUMB_SIZE;
  const { lines, font } = titleLayout(spec.title, measure);
  const step = font * LINE_HEIGHT;
  const titleH = lines.length * step;

  // Drawing fills what's left, keeping the project's shape.
  const room = h - TOP - BOTTOM - titleH - GAP;
  const aspect = project.size[0] / project.size[1];
  const drawW = Math.round(Math.min(w, room * aspect));
  const drawH = Math.round(drawW / aspect);

  // Title and drawing as one block, centred between the overlay margins.
  const top = TOP + Math.max(0, room - drawH) / 2;
  const texts = lines.map((line, i) => `<text x="${w / 2}" y="${Math.round(top + i * step + font * BASELINE)}">${escape(line)}</text>`).join('');

  const timeline = compileTimeline(project);
  const entry = timeline.scenes[spec.scene];
  const frame = timeline.frame(entry.offset + Math.min(spec.at, entry.duration - 1), drawW, drawH, FrameText.None);
  const drawing = `<g transform="translate(${Math.round((w - drawW) / 2)},${Math.round(top + titleH + GAP)})">${frame}</g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<rect width="100%" height="100%" fill="${PAPER}"/>`
    + `<g font-family="Gaegu, cursive" font-weight="${BOLD}" font-size="${font}" fill="${INK}" text-anchor="middle">${texts}</g>`
    + `${drawing}</svg>`;
}

import type { CaptionStyle } from './types.ts';
import type { Bounds } from './geometry.ts';
import { resolveColor } from './palette.ts';

// Scene captions and CC lines, drawn in one project-wide style.

export const CaptionLook = { Paper: 'paper', Dark: 'dark', Outline: 'outline', Highlight: 'highlight' } as const;
export const CaptionSize = { Small: 'small', Medium: 'medium', Large: 'large' } as const;
export const CaptionPlace = { Bottom: 'bottom', Middle: 'middle', Top: 'top' } as const;

const PAPER_FILL = '#f8f5ea';
const EDGE = '#d8d2bd';
const DARK = '#222';
const MARGIN = 40;
const SIDE = 16;
const PAD = 12;
const LINE_HEIGHT = 1.27;
const CHAR_WIDTH = 0.55;
const OUTLINE_PX = 6;
const MAX_COLOR = 40;

// Font size and wrap width (characters) per size.
const SIZES = { small: { font: 24, wrap: 44 }, medium: { font: 30, wrap: 36 }, large: { font: 38, wrap: 28 } };
const DEFAULT_COLOR = { paper: 'ink', dark: '#fff', outline: 'ink', highlight: 'ink' };
const DEFAULT_BACKGROUND = { paper: PAPER_FILL, dark: DARK, outline: '#fff', highlight: 'yellow' };

const escape = (v: string) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && (line + ' ' + word).length > width) { lines.push(line); line = word; } else { line = line ? `${line} ${word}` : word; }
  }
  if (line) { lines.push(line); }
  return lines;
}

function layout(text: string, [w, h]: [number, number], style: CaptionStyle) {
  const { font, wrap: width } = SIZES[style.size ?? 'medium'];
  const lines = wrap(text, width);
  const step = Math.round(font * LINE_HEIGHT);
  const boxH = lines.length * step + PAD * 2;
  const place = style.place ?? 'bottom';
  const y = place === 'top' ? MARGIN : place === 'middle' ? (h - boxH) / 2 : h - MARGIN - boxH;
  return { lines, font, step, box: { x: SIDE, y, w: w - SIDE * 2, h: boxH } };
}

// Where the caption sits, e.g. to click it on the stage.
export function captionBox(text: string, size: [number, number], style: CaptionStyle = {}): Bounds {
  return layout(text, size, style).box;
}

export function captionSvg(text: string, size: [number, number], style: CaptionStyle = {}): string {
  const look = style.look ?? 'paper';
  const { lines, font, step, box } = layout(text, size, style);
  const color = resolveColor(style.color ?? DEFAULT_COLOR[look], DARK);
  const fill = resolveColor(style.background ?? DEFAULT_BACKGROUND[look], 'none');
  const cx = size[0] / 2;
  const baseline = (i: number) => box.y + PAD + step * (i + 1) - (step - font) / 2 - font * 0.15;

  const back = look === 'paper' ? `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="14" fill="${fill}" fill-opacity=".94" stroke="${EDGE}"/>`
    : look === 'dark' ? `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="14" fill="${fill}" fill-opacity=".82"/>`
    : look === 'highlight' ? lines.map((l, i) => {
      const lw = l.length * font * CHAR_WIDTH + PAD * 2;
      return `<rect x="${cx - lw / 2}" y="${box.y + PAD + step * i}" width="${lw}" height="${step}" rx="6" fill="${fill}" fill-opacity=".85"/>`;
    }).join('')
    : '';
  const outline = look === 'outline' ? ` stroke="${fill}" stroke-width="${OUTLINE_PX}" stroke-linejoin="round" paint-order="stroke"` : '';
  const texts = lines.map((l, i) => `<text x="${cx}" y="${baseline(i)}" text-anchor="middle" font-size="${font}" font-weight="700" fill="${color}"${outline}>${escape(l)}</text>`).join('');
  return `<g>${back}${texts}</g>`;
}

export function parseCaptionStyle(value: unknown): CaptionStyle | undefined {
  if (value === undefined) { return undefined; }
  const s = value as Record<string, unknown>;
  const check = <T extends string>(v: unknown, allowed: Record<string, T>, name: string): T | undefined => {
    if (v === undefined) { return undefined; }
    if (!Object.values(allowed).includes(v as T)) { throw new Error(`Unknown caption ${name}`); }
    return v as T;
  };
  for (const key of ['color', 'background'] as const) {
    if (s[key] !== undefined && (typeof s[key] !== 'string' || (s[key] as string).length > MAX_COLOR)) { throw new Error('Caption colours must be colour names'); }
  }
  const out: CaptionStyle = {};
  const look = check(s.look, CaptionLook, 'look');
  const size = check(s.size, CaptionSize, 'size');
  const place = check(s.place, CaptionPlace, 'position');
  if (look) { out.look = look; }
  if (size) { out.size = size; }
  if (place) { out.place = place; }
  if (s.color !== undefined) { out.color = s.color as string; }
  if (s.background !== undefined) { out.background = s.background as string; }
  return out;
}

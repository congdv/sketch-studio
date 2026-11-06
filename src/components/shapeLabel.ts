import type { ElementType, SceneElement } from '../engine/types';

type Kind = ElementType | 'group' | 'figure';

const GLYPHS: Record<Kind, string> = {
  rect: '▭', ellipse: '◯', polygon: '△', line: '╱', arrow: '→', path: '〰', text: 'T', group: '❖', figure: '웃',
};

const KINDS: Record<Kind, string> = {
  rect: 'Rectangle', ellipse: 'Ellipse', polygon: 'Polygon', line: 'Line', arrow: 'Arrow', path: 'Pen stroke', text: 'Text', group: 'Component', figure: 'Figure',
};

export function shapeGlyph(type: Kind): string { return GLYPHS[type]; }

export function shapeKind(type: Kind): string { return KINDS[type]; }

// Human name for lists: the text itself, the component name, or the kind.
export function shapeName(el: SceneElement): string {
  if (el.type === 'text') { return el.text || 'Text'; }
  if (el.type === 'group') { return el.name; }
  // Fill tool shapes: an outline-less polygon.
  if (el.type === 'polygon' && el.stroke === 'none') { return 'Fill'; }
  return KINDS[el.type];
}

// Gaegu ships these three weights (public/fonts), so editor and export match.
export const TEXT_WEIGHTS = [
  { value: 300, label: 'Light' },
  { value: 400, label: 'Regular' },
  { value: 700, label: 'Bold' },
];
export const DEFAULT_WEIGHT = 400;

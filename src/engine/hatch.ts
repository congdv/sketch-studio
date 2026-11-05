import type { FillStyle as FillStyleName } from './types.ts';

// Fill patterns, named the way a sketch artist would.
export const FillStyle = {
  Hachure: 'hachure', Solid: 'solid', Zigzag: 'zigzag', CrossHatch: 'cross-hatch',
  Dots: 'dots', Dashed: 'dashed', ZigzagLine: 'zigzag-line',
} as const satisfies Record<string, FillStyleName>;

export const FILL_STYLES: { id: FillStyleName; label: string; hint: string }[] = [
  { id: FillStyle.Hachure, label: 'Hatching', hint: 'Parallel strokes' },
  { id: FillStyle.Solid, label: 'Solid', hint: 'A block of colour' },
  { id: FillStyle.Zigzag, label: 'Connected', hint: 'Hatch strokes joined back and forth' },
  { id: FillStyle.CrossHatch, label: 'Cross-hatching', hint: 'Two sets crossing at right angles' },
  { id: FillStyle.Dots, label: 'Stippling', hint: 'Small dots' },
  { id: FillStyle.Dashed, label: 'Dashed', hint: 'Short dashes in rows' },
  { id: FillStyle.ZigzagLine, label: 'Sawtooth', hint: 'Each row is a zigzag' },
];

export const DEFAULT_ANGLE = -41;
export const DEFAULT_GAP = 8;
// Smaller gaps mean thousands of strokes and slow exports.
export const MIN_GAP = 3;
export const MAX_GAP = 60;

export const isFillStyle = (v: unknown): v is FillStyleName => FILL_STYLES.some((s) => s.id === v);

// rough.js options for a filled shape; old shapes without a style stay solid.
export function fillOptions(e: { fillStyle?: FillStyleName; hachureAngle?: number; hachureGap?: number }) {
  const fillStyle = e.fillStyle ?? FillStyle.Solid;
  if (fillStyle === FillStyle.Solid) { return { fillStyle }; }
  return { fillStyle, hachureAngle: e.hachureAngle ?? DEFAULT_ANGLE, hachureGap: Math.max(MIN_GAP, e.hachureGap ?? DEFAULT_GAP) };
}

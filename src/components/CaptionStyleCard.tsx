import type { CaptionStyle } from '../engine/types';
import { CaptionLook, CaptionPlace, CaptionSize } from '../engine/caption';
import { Card, Segmented, Swatches } from './ui';

const LOOKS = [
  { value: CaptionLook.Paper, label: 'Paper' },
  { value: CaptionLook.Dark, label: 'Dark' },
  { value: CaptionLook.Outline, label: 'Outline' },
  { value: CaptionLook.Highlight, label: 'Marker' },
];
const SIZES = [
  { value: CaptionSize.Small, label: 'S' },
  { value: CaptionSize.Medium, label: 'M' },
  { value: CaptionSize.Large, label: 'L' },
];
const PLACES = [
  { value: CaptionPlace.Bottom, label: 'Bottom' },
  { value: CaptionPlace.Middle, label: 'Middle' },
  { value: CaptionPlace.Top, label: 'Top' },
];
// Text colour each look uses until one is picked.
const AUTO_COLOR = { paper: 'ink', dark: '#fff', outline: 'ink', highlight: 'ink' };
const WHITE = '#fff';
// What the background colour paints in each look, and its automatic value.
const BACKGROUND_LABEL = { paper: 'Background', dark: 'Background', outline: 'Edge colour', highlight: 'Marker colour' };
const AUTO_BACKGROUND = { paper: 'paper', dark: 'dark', outline: 'white', highlight: 'yellow' };

interface Props { style: CaptionStyle; onChange: (style: CaptionStyle) => void }

// Project-wide look of scene captions and CC lines.
export function CaptionStyleCard({ style, onChange }: Props) {
  const look = style.look ?? CaptionLook.Paper;
  const set = (patch: Partial<CaptionStyle>) => onChange({ ...style, ...patch });

  return <section id="caption-style"><Card title="Caption style">
    <span className="hint">Applies to every scene's caption and CC lines.</span>
    <Segmented label="Caption look" options={LOOKS} value={look} onChange={(v) => set({ look: v, color: undefined, background: undefined })} />
    <div className="field"><span className="fieldLabel">Size</span>
      <Segmented label="Caption size" options={SIZES} value={style.size ?? CaptionSize.Medium} onChange={(size) => set({ size })} /></div>
    <div className="field"><span className="fieldLabel">Position</span>
      <Segmented label="Caption position" options={PLACES} value={style.place ?? CaptionPlace.Bottom} onChange={(place) => set({ place })} /></div>
    <span className="hint">Text colour · {style.color ?? `${AUTO_COLOR[look]} (auto)`}</span>
    <Swatches label="Caption text colour" extra={[WHITE]} value={style.color ?? ''} onChange={(color) => set({ color })} />
    <span className="hint">{BACKGROUND_LABEL[look]} · {style.background ?? `${AUTO_BACKGROUND[look]} (auto)`}</span>
    <Swatches label={`Caption ${BACKGROUND_LABEL[look].toLowerCase()}`} extra={[WHITE]} allowNone={look !== CaptionLook.Outline}
      value={style.background ?? ''} onChange={(background) => set({ background })} />
  </Card></section>;
}

import { useState } from 'react';
import type { SceneElement } from '../engine/types';
import type { StylePatch } from '../engine/geometry';
import { DEFAULT_WEIGHT, TEXT_WEIGHTS, shapeGlyph, shapeName } from './shapeLabel';
import { Button, Card, Segmented, Stepper, Swatches } from './ui';
import { Variant } from './variant';

const MS_PER_SECOND = 1000;
const STEP_S = 0.1;
const DEFAULT_SHIFT_S = 2;
const DEFAULT_WIDTH = 3;
const MAX_WIDTH = 20;
const FILLED = new Set(['rect', 'ellipse', 'polygon']);

// The value all items share, or '' when they differ.
function shared(values: (string | undefined)[], fallback: string): string {
  const all = values.map((v) => v ?? fallback);
  return all.every((v) => v === all[0]) ? all[0] : '';
}

interface Props {
  elements: SceneElement[];
  // Missing in the component editor: components cannot contain components.
  onGroup?: (name: string) => void;
  // Effective start (ms) of each picked shape.
  starts: number[];
  onTogether: (startMs?: number) => void;
  // Move all picked shapes later (+ms) or earlier (-ms), gaps kept.
  onShift: (deltaMs: number) => void;
  // Two outline shapes picked: the earlier one turns into the later one.
  onMorph?: () => void;
  onStyle: (patch: StylePatch) => void;
  // Component editor: tag picked parts as one group, or split the group they share.
  sharedGroup?: string;
  onSimpleGroup?: () => void;
  onUngroup?: (name: string) => void;
  // Save a copy of the picked items as a new library component.
  onAddToLibrary?: (name: string) => void;
  onDelete: () => void;
  // Copy to paste into another scene or project (Cmd/Ctrl+C).
  onCopy: () => void;
  onClear: () => void;
}

// Several shapes picked with Shift or Cmd: group them into one component.
export function GroupPanel({ elements, starts, onGroup, onTogether, onShift, onMorph, onStyle, sharedGroup, onSimpleGroup, onUngroup, onAddToLibrary, onDelete, onCopy, onClear }: Props) {
  const firstText = elements.find((e) => e.type === 'text');
  const [name, setName] = useState(firstText?.type === 'text' ? firstText.text : 'Group');
  // Name last added to the library, so the button confirms it once.
  const [added, setAdded] = useState('');
  const together = starts.every((t) => t === starts[0]);
  // How far "Move in time" moves the picked shapes, as typed (seconds).
  const [shiftBy, setShiftBy] = useState(String(DEFAULT_SHIFT_S));
  const shiftSeconds = Number(shiftBy);
  const shiftMs = Number.isFinite(shiftSeconds) && shiftSeconds > 0 ? Math.round(shiftSeconds * MS_PER_SECOND) : 0;

  // What the style controls apply to.
  const drawn = elements.filter((e) => e.type !== 'text' && e.type !== 'group');
  const filled = drawn.filter((e) => FILLED.has(e.type));
  const texts = elements.filter((e) => e.type === 'text');
  const stroke = shared(drawn.map((e) => 'stroke' in e ? e.stroke : undefined), 'ink');
  const fill = shared(filled.map((e) => 'fill' in e ? e.fill : undefined), 'none');
  const textColor = shared(texts.map((e) => e.type === 'text' ? e.color : undefined), 'ink');
  const widths = drawn.map((e) => ('width' in e ? e.width : undefined) ?? DEFAULT_WIDTH);
  const width = widths.every((w) => w === widths[0]) ? widths[0] : null;
  // Shared text weight; 0 (nothing highlighted) when picked texts differ.
  const weights = texts.map((e) => (e.type === 'text' ? e.weight : undefined) ?? DEFAULT_WEIGHT);
  const weight = weights.every((w) => w === weights[0]) ? weights[0] ?? DEFAULT_WEIGHT : 0;
  const shown = Math.min(...starts);
  // Typed start time, applied on Enter or when leaving the field.
  const [typed, setTyped] = useState<string | null>(null);
  function applyTyped() {
    const seconds = Number(typed);
    if (typed !== null && typed.trim() && Number.isFinite(seconds) && seconds >= 0) { onTogether(Math.round(seconds * MS_PER_SECOND)); }
    setTyped(null);
  }

  return <>
    <div className="panelHead">
      <div className="glyphTile">❖</div>
      <div>
        <h2 className="panelTitle">{elements.length} picked</h2>
        <div className="panelSub">Shift or Cmd click to add or remove</div>
      </div>
      <button type="button" className="closeBtn" title="Clear selection" onClick={onClear}>✕</button>
    </div>

    <Card>
      {elements.map((e, i) => <div key={i} className="shapeRow"><span className="glyph">{shapeGlyph(e.type)}</span><span className="name">{shapeName(e)}</span></div>)}
    </Card>

    {onSimpleGroup && <Card title="Group">
      {sharedGroup && onUngroup
        ? <Button variant={Variant.Ghost} className="wide" onClick={() => onUngroup(sharedGroup)}>Ungroup {sharedGroup}</Button>
        : <Button variant={Variant.Primary} className="wide" onClick={onSimpleGroup}>▣ Group these parts</Button>}
      <span className="hint">A grouped part picks its whole group when clicked, so it moves, scales and restyles as one. Alt-click picks just one part.</span>
    </Card>}

    <Card title="Appear together">
      <div className="grid2">
        <label className="field"><span className="fieldLabel">Starts at (s){together ? '' : ' · now different'}</span>
          <input className="input" type="number" aria-label="Start time for picked shapes" min="0" step={STEP_S}
            value={typed ?? (shown / MS_PER_SECOND).toFixed(1)} onChange={(e) => setTyped(e.target.value)}
            onBlur={applyTyped} onKeyDown={(e) => { if (e.key === 'Enter') { applyTyped(); } }} /></label>
        <Button variant={Variant.Ghost} onClick={() => onTogether()}>⇉ Earliest</Button>
      </div>
      <span className="hint">Type a time and press Enter to start all picked shapes then, or use the earliest of their starts. Each keeps its own entrance and length.</span>
    </Card>

    <Card title="Move in time">
      <div className="grid2">
        <label className="field"><span className="fieldLabel">By (s)</span>
          <input className="input" type="number" aria-label="Seconds to move picked shapes" min={STEP_S} step={STEP_S}
            value={shiftBy} onChange={(e) => setShiftBy(e.target.value)} /></label>
        <div className="btnRow">
          <Button variant={Variant.Ghost} disabled={!shiftMs} onClick={() => onShift(-shiftMs)}>◀ Earlier</Button>
          <Button variant={Variant.Ghost} disabled={!shiftMs} onClick={() => onShift(shiftMs)}>Later ▶</Button>
        </div>
      </div>
      <span className="hint">Moves all picked shapes together and keeps their gaps. Shortcut: ⌥← / ⌥→ for 1s, ⌥⇧← / ⌥⇧→ for 5s.</span>
    </Card>

    {onMorph && <Card title="Morph">
      <Button variant={Variant.Ghost} className="wide" onClick={onMorph}>⤳ Turn the first into the second</Button>
      <span className="hint">The shape that appears first bends into the other one's outline when that one would appear. They become one shape.</span>
    </Card>}

    {(drawn.length > 0 || texts.length > 0) && <Card title="Style">
      {drawn.length > 0 && <>
        <Stepper label="Line width" value={width === null ? 'mixed' : String(width)}
          onDec={() => onStyle({ width: Math.max(0, (width ?? DEFAULT_WIDTH) - 1) })}
          onInc={() => onStyle({ width: Math.min(MAX_WIDTH, (width ?? DEFAULT_WIDTH) + 1) })} />
        <span className="hint">Line colour{stroke ? ` · ${stroke}` : ' · mixed'}</span>
        <Swatches label="Line colour for picked shapes" allowNone={filled.length > 0} value={stroke} onChange={(c) => onStyle({ stroke: c })} />
      </>}
      {filled.length > 0 && <>
        <span className="hint">Fill{fill ? ` · ${fill}` : ' · mixed'}</span>
        <Swatches label="Fill for picked shapes" allowNone value={fill} onChange={(c) => onStyle({ fill: c })} />
      </>}
      {texts.length > 0 && <>
        <Segmented label="Text weight for picked shapes" options={TEXT_WEIGHTS} value={weight}
          onChange={(w) => onStyle({ weight: w })} />
        <span className="hint">Text colour{textColor ? ` · ${textColor}` : ' · mixed'}</span>
        <Swatches label="Text colour for picked shapes" value={textColor} onChange={(c) => onStyle({ color: c })} />
      </>}
      {elements.some((e) => e.type === 'group') && <span className="hint">Placed components keep their own style. Edit them in the component editor.</span>}
    </Card>}

    {(onGroup || onAddToLibrary) && <Card title={onGroup ? 'Make a component' : 'Add to library'}>
      <label className="field"><span className="hint">Component name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      {onAddToLibrary && <Button variant={onGroup ? Variant.Ghost : Variant.Primary} className="wide" disabled={!name.trim() || added === name.trim()}
        onClick={() => { onAddToLibrary(name.trim()); setAdded(name.trim()); }}>{added === name.trim() ? '✓ Added to library' : '＋ Add to library'}</Button>}
      {onGroup && <Button variant={Variant.Primary} className="wide" disabled={!name.trim()} onClick={() => onGroup(name.trim())}>❖ Group into component</Button>}
      <span className="hint">Add to library saves a copy to reuse in any project; nothing here changes.{onGroup ? ' Group also swaps the picked items for that component in this spot.' : ''}</span>
    </Card>}

    <div className="btnRow">
      <button type="button" className="btn btn-ghost" title="Copy (⌘C), then paste in any scene or project (⌘V)" onClick={onCopy}>Copy {elements.length} shapes</button>
      <button type="button" className="btn btn-ghost btn-danger" onClick={onDelete}>Delete {elements.length} shapes</button>
    </div>
  </>;
}

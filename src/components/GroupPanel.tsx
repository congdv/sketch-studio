import { useState } from 'react';
import type { SceneElement } from '../engine/types';
import { shapeGlyph, shapeName } from './shapeLabel';
import { Button, Card } from './ui';
import { Variant } from './variant';

const MS_PER_SECOND = 1000;
const STEP_S = 0.1;

interface Props {
  elements: SceneElement[];
  // Missing in the component editor: components cannot contain components.
  onGroup?: (name: string) => void;
  // Effective start (ms) of each picked shape.
  starts: number[];
  onTogether: (startMs?: number) => void;
  onDelete: () => void;
  onClear: () => void;
}

// Several shapes picked with Shift or Cmd: group them into one component.
export function GroupPanel({ elements, starts, onGroup, onTogether, onDelete, onClear }: Props) {
  const firstText = elements.find((e) => e.type === 'text');
  const [name, setName] = useState(firstText?.type === 'text' ? firstText.text : 'Group');
  const together = starts.every((t) => t === starts[0]);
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

    {onGroup && <Card title="Group into component">
      <label className="field"><span className="hint">Component name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <Button variant={Variant.Primary} className="wide" disabled={!name.trim()} onClick={() => onGroup(name.trim())}>❖ Group</Button>
      <span className="hint">They become one component in the same spot, drawn in together. It is saved to your library, so you can redraw it with AI or reuse it.</span>
    </Card>}

    <button type="button" className="btn btn-ghost btn-danger" onClick={onDelete}>Delete {elements.length} shapes</button>
  </>;
}

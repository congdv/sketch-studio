import { useState } from 'react';
import type { SceneElement } from '../engine/types';
import { shapeGlyph, shapeName } from './shapeLabel';
import { Button, Card } from './ui';
import { Variant } from './variant';

interface Props {
  elements: SceneElement[];
  // Missing in the component editor: components cannot contain components.
  onGroup?: (name: string) => void;
  onTogether: () => void;
  onDelete: () => void;
  onClear: () => void;
}

// Several shapes picked with Shift or Cmd: group them into one component.
export function GroupPanel({ elements, onGroup, onTogether, onDelete, onClear }: Props) {
  const firstText = elements.find((e) => e.type === 'text');
  const [name, setName] = useState(firstText?.type === 'text' ? firstText.text : 'Group');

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
      <Button variant={Variant.Ghost} className="wide" onClick={onTogether}>⇉ Start at the same time</Button>
      <span className="hint">All picked shapes come in at once, at the earliest of their start times. Each keeps its own entrance and length.</span>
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

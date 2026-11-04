import { useState } from 'react';
import type { Cue } from '../engine/types';
import { Card } from './ui';

const MS_PER_SECOND = 1000;

interface Props {
  cue: Cue;
  index: number;
  count: number;
  sceneMs: number;
  onChange: (cue: Cue) => void;
  onDelete: () => void;
  onStep: (index: number) => void;
  onClose: () => void;
}

// One selected CC line: its text and when it shows.
export function CuePanel({ cue, index, count, sceneMs, onChange, onDelete, onStep, onClose }: Props) {
  // Typed times apply on Enter or when leaving the field.
  const [typed, setTyped] = useState<{ from?: string; to?: string }>({});

  function apply(key: 'from' | 'to') {
    const seconds = Number(typed[key]);
    setTyped((t) => ({ ...t, [key]: undefined }));
    if (typed[key] === undefined || !typed[key]!.trim() || !Number.isFinite(seconds)) { return; }
    const ms = Math.round(seconds * MS_PER_SECOND);
    if (key === 'from' && ms >= 0 && ms < cue.end) { onChange({ ...cue, start: ms }); }
    if (key === 'to' && ms > cue.start && ms <= sceneMs) { onChange({ ...cue, end: ms }); }
  }

  function field(key: 'from' | 'to', label: string, ms: number) {
    return <label className="field"><span className="fieldLabel">{label} (s)</span>
      <input className="input" type="number" min="0" step="0.1" aria-label={`Caption ${label}`}
        value={typed[key] ?? (ms / MS_PER_SECOND).toFixed(1)} onChange={(e) => setTyped((t) => ({ ...t, [key]: e.target.value }))}
        onBlur={() => apply(key)} onKeyDown={(e) => { if (e.key === 'Enter') { apply(key); } }} /></label>;
  }

  return <>
    <div className="panelHead">
      <div className="glyphTile">CC</div>
      <div>
        <h2 className="panelTitle">Caption line {index + 1}</h2>
        <div className="panelSub">{index + 1} of {count} · {((cue.end - cue.start) / MS_PER_SECOND).toFixed(1)}s on screen</div>
      </div>
      <button type="button" className="closeBtn" title="Back to scene" onClick={onClose}>✕</button>
    </div>

    <Card title="When it shows">
      <div className="grid2">{field('from', 'From', cue.start)}{field('to', 'To', cue.end)}</div>
      <span className="hint">Type a time and press Enter, or drag the ends of the bar in the timeline.</span>
    </Card>

    <Card title="Text">
      <textarea className="textarea caption" rows={2} aria-label="Caption text" value={cue.text}
        onChange={(e) => onChange({ ...cue, text: e.target.value })} />
    </Card>

    <div className="btnRow">
      <button type="button" className="btn btn-ghost" disabled={index === 0} onClick={() => onStep(index - 1)}>‹ Previous</button>
      <button type="button" className="btn btn-ghost" disabled={index >= count - 1} onClick={() => onStep(index + 1)}>Next ›</button>
    </div>
    <button type="button" className="btn btn-ghost btn-danger" onClick={onDelete}>Delete line</button>
  </>;
}

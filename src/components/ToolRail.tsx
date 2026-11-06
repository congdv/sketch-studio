import { useState, type ReactNode } from 'react';
import type { ElementType } from '../engine/types';
import { TEMPLATES } from '../engine/templates';
import { Tool } from './tool';
import { shapeGlyph, shapeKind } from './shapeLabel';
import { MicIcon } from './icons';

const SHAPES = Object.keys(TEMPLATES) as ElementType[];
const FLYOUT_TOP = '170px';

const SCENE_TOOLS: { tool: Tool; glyph: ReactNode; label: string; key?: string }[] = [
  { tool: Tool.Select, glyph: '↖', label: 'Select', key: 'V' },
  { tool: Tool.Pen, glyph: '✎', label: 'Pen', key: 'P' },
  { tool: Tool.Fill, glyph: '▧', label: 'Fill', key: 'F' },
  { tool: Tool.Lesson, glyph: '✦', label: 'AI' },
  { tool: Tool.Library, glyph: '❖', label: 'Library' },
  { tool: Tool.Sound, glyph: '♪', label: 'Sound' },
  { tool: Tool.Voice, glyph: <MicIcon />, label: 'Voice' },
  { tool: Tool.Export, glyph: '⤓', label: 'Export' },
];
const COMPONENT_TOOLS = new Set<Tool>([Tool.Select, Tool.Pen, Tool.Fill, Tool.Library]);

interface Props {
  tool: Tool;
  inComponent: boolean;
  disabled: boolean;
  onTool: (tool: Tool) => void;
  onAddShape: (type: ElementType | 'figure') => void;
}

// Left tool rail. Shape opens a flyout of shape types to add.
export function ToolRail({ tool, inComponent, disabled, onTool, onAddShape }: Props) {
  const [flyout, setFlyout] = useState(false);
  const tools = inComponent ? SCENE_TOOLS.filter((t) => COMPONENT_TOOLS.has(t.tool)) : SCENE_TOOLS;

  function railButton(id: string, glyph: ReactNode, label: string, on: boolean, pick: () => void, title = label) {
    return <button key={id} type="button" className={`railBtn ${on ? 'on' : ''}`} title={title} disabled={disabled}
      aria-pressed={on} onClick={pick}><i>{glyph}</i>{label}</button>;
  }

  const [first, second, ...rest] = tools.map((t) => railButton(t.tool, t.glyph, t.label, !flyout && tool === t.tool,
    () => { setFlyout(false); onTool(t.tool); }, t.key ? `${t.label} (${t.key})` : t.label));

  return <nav className="rail" aria-label="Tools">
    {first}{second}
    {railButton('shape', '＋', 'Shape', flyout, () => setFlyout(!flyout), 'Add a shape')}
    {rest}
    {flyout && !disabled && <div className="flyout" style={{ top: FLYOUT_TOP }}>
      <div className="fieldLabel">Add to {inComponent ? 'component' : 'scene'}</div>
      {SHAPES.map((type) => <button key={type} type="button" className="menuItem"
        onClick={() => { setFlyout(false); onAddShape(type); }}><span>{shapeGlyph(type)}</span>{shapeKind(type)}</button>)}
      {!inComponent && <button type="button" className="menuItem" onClick={() => { setFlyout(false); onAddShape('figure'); }}>
        <span>{shapeGlyph('figure')}</span>Stick figure</button>}
    </div>}
  </nav>;
}

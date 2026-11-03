import { useState } from 'react';
import { svgToParts } from '../engine/svg';
import type { ShapeElement } from '../engine/types';
import { Button, Card } from './ui';
import { Variant } from './variant';

const COPIED_MS = 2000;

interface Props {
  name: string;
  size: [number, number];
  onUse: (size: [number, number], elements: ShapeElement[]) => void;
}

// Ask any model on the web for an SVG, paste it back, and it becomes sketch parts.
function promptFor(name: string, [w, h]: [number, number]) {
  return `Draw "${name}" as a simple line-art SVG for a hand-drawn explainer video.
Rules: one <svg> with viewBox="0 0 ${Math.round(w)} ${Math.round(h)}". Use only rect, circle, ellipse, line, polyline, polygon, path and text.
Outlines with stroke-width 2-3, flat fills only (no gradients, filters, images, masks or clip paths). Fewer than 150 shapes.
Keep labels short. Reply with only the SVG code.`;
}

export function PasteSvg({ name, size, onUse }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(promptFor(name, size));
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch { setError('Could not copy. Select the prompt text manually.'); }
  }

  function use() {
    try {
      const parts = svgToParts(text);
      if (!window.confirm(`Replace the parts of ${name} with ${parts.elements.length} parts from the SVG?`)) { return; }
      onUse(parts.size, parts.elements);
      setText(''); setError('');
    } catch (e) { setError((e as Error).message); }
  }

  return <Card title="Paste from another AI">
    <span className="hint">1. Copy the prompt and ask ChatGPT, Gemini or any model for the drawing. 2. Paste its SVG here.</span>
    <Button variant={Variant.Ghost} onClick={() => void copyPrompt()}>{copied ? '✓ Prompt copied' : '⧉ Copy prompt'}</Button>
    <textarea className="textarea" rows={4} aria-label="SVG code" value={text} placeholder="<svg viewBox=…>…</svg>"
      spellCheck={false} onChange={(e) => setText(e.target.value)} />
    <Button variant={Variant.Primary} className="wide" disabled={!text.trim()} onClick={use}>Use this drawing</Button>
    <span className="hint">Lines and shapes are redrawn in the sketch style. Gradients, photos and filters are dropped.</span>
    <div className="error" role="status">{error}</div>
  </Card>;
}

import { useEffect, useRef, useState } from 'react';
import type { DrawingComponent } from '../engine/types';
import { generateComponent, getAgents, type Provider } from '../store/generation';
import { Button, Card, Segmented } from './ui';
import { Variant } from './variant';

const AGENTS: { value: Provider; label: string }[] = [
  { value: 'claude', label: 'Claude Code' },
  { value: 'codex', label: 'ChatGPT' },
];

interface Props {
  // The picked parts, cut out as a small drawing.
  parts: DrawingComponent;
  count: number;
  onBusy: (busy: boolean) => void;
  onResult: (drawing: DrawingComponent) => void;
}

// Component editor: redraw only the selected parts with AI.
export function RefineParts({ parts, count, onBusy, onResult }: Props) {
  const [provider, setProvider] = useState<Provider>('claude');
  const [agents, setAgents] = useState<Record<Provider, boolean> | null>(null);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    void getAgents().then(setAgents).catch((e: Error) => setError(e.message));
    return () => { abort.current?.abort(); };
  }, []);

  async function refine() {
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true); onBusy(true); setError('');
    try {
      onResult(await generateComponent(provider, prompt, controller.signal, parts));
      setPrompt('');
    } catch (e) {
      setError(controller.signal.aborted ? 'Cancelled. Nothing was changed.' : (e as Error).message);
    } finally { setBusy(false); onBusy(false); abort.current = null; }
  }

  const options = AGENTS.map((a) => ({ ...a, disabled: busy || agents?.[a.value] === false }));
  return <Card title={`Refine ${count === 1 ? 'this part' : `these ${count} parts`} with AI`}>
    <Segmented label="Agent" options={options} value={provider} onChange={setProvider} />
    <textarea className="textarea" rows={2} aria-label="Refine instruction" value={prompt} disabled={busy} maxLength={8000}
      placeholder="Make this a proper outline of Yukon, keep the label" onChange={(e) => setPrompt(e.target.value)} />
    {busy
      ? <><p>{AGENTS.find((a) => a.value === provider)?.label} is redrawing… this can take a minute.</p>
        <Button variant={Variant.Text} onClick={() => abort.current?.abort()}>Cancel</Button></>
      : <Button variant={Variant.Primary} className="wide" disabled={!prompt.trim() || agents?.[provider] === false} onClick={() => void refine()}>✦ Refine</Button>}
    <span className="hint">Only the selected parts are sent and replaced. The result is fitted into the same spot; other parts stay as they are.</span>
    <div className="error" role="status">{error}</div>
  </Card>;
}

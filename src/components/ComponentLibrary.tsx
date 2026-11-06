import { useEffect, useRef, useState } from 'react';
import type { DrawingComponent } from '../engine/types';
import { generateComponent, getAgents, type Provider } from '../store/generation';
import { COMPONENT_DRAG } from '../engine/components';
import { Button, Card, Segmented } from './ui';
import { Variant } from './variant';

const AGENTS: { value: Provider; label: string }[] = [
  { value: 'claude', label: 'Claude Code' },
  { value: 'codex', label: 'ChatGPT' },
];

interface Props {
  components: DrawingComponent[];
  draft?: DrawingComponent;
  onNew: () => void;
  onOpen: (component: DrawingComponent) => void;
  onPlace: (component: DrawingComponent) => void;
  onGenerate: (component: DrawingComponent) => void;
  onBusy: (busy: boolean) => void;
}

// AI drawing card plus saved components. In the component editor, only the AI card (refine).
export function ComponentLibrary({ components, draft, onNew, onOpen, onPlace, onGenerate, onBusy }: Props) {
  const [prompt, setPrompt] = useState('');
  const [provider, setProvider] = useState<Provider>('codex');
  const [agents, setAgents] = useState<Record<Provider, boolean> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    void getAgents().then(setAgents).catch((e: Error) => setError(e.message));
    return () => { abort.current?.abort(); };
  }, []);

  async function generate() {
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true); onBusy(true); setError('');
    try {
      const component = await generateComponent(provider, prompt, controller.signal, draft);
      onGenerate(component);
      setPrompt('');
    } catch (e) {
      setError(controller.signal.aborted ? 'Generation cancelled. Your drawing is unchanged.' : (e as Error).message);
    } finally { setBusy(false); onBusy(false); abort.current = null; }
  }

  const agentOptions = AGENTS.map((a) => ({ ...a, disabled: busy || agents?.[a.value] === false,
    title: a.value === 'codex' ? 'ChatGPT through the Codex CLI' : undefined }));

  return <>
    {!draft && <div className="cardHead"><h2 className="panelTitle">Components</h2>
      <Button variant={Variant.Text} disabled={busy} onClick={onNew}>＋ New</Button></div>}

    <Card title={draft ? 'Refine with AI' : 'Draw one with AI'}>
      <Segmented label="Agent" options={agentOptions} value={provider} onChange={setProvider} />
      <textarea className="textarea" rows={2} aria-label="Description" value={prompt} disabled={busy} maxLength={8000}
        placeholder={draft ? 'Change the label and add an orange arrow' : 'Describe a drawing'}
        onChange={(e) => setPrompt(e.target.value)} />
      {busy
        ? <><p>{AGENTS.find((a) => a.value === provider)?.label} is drawing… this can take a few minutes.</p>
          <Button variant={Variant.Text} onClick={() => abort.current?.abort()}>Cancel</Button></>
        : <Button variant={Variant.Primary} className="wide" disabled={!prompt.trim() || agents?.[provider] === false}
          onClick={() => void generate()}>✦ {draft ? 'Refine' : 'Generate'}</Button>}
      <span className="hint">{draft ? 'Then fix details by hand with the pen and point handles.' : 'Uses your local agent sign-in. Parts open as an editable draft.'}</span>
      <div className="error" role="status">{error}</div>
    </Card>

    {!draft && <>
      <span className="hint">Saved once, placed anywhere. Click Add or drag onto the page. Editing one changes the library only; copies already placed stay as they are.</span>
      <div className="libCards">
        {components.map((c) => <article key={c.id} className="libCard" draggable={!busy} onDragStart={(e) => {
          e.dataTransfer.setData(COMPONENT_DRAG, c.id); e.dataTransfer.effectAllowed = 'copy';
        }}>
          <div className="libThumb">{c.name.charAt(0).toUpperCase()}</div>
          <div className="libName"><strong>{c.name}</strong><span>{c.elements.length} parts</span></div>
          <div className="btnRow">
            <button type="button" className="addBtn" disabled={busy} onClick={() => onPlace(c)}>＋ Add</button>
            <button type="button" className="editBtn" disabled={busy} onClick={() => onOpen(c)}>Edit</button>
          </div>
        </article>)}
      </div>
      {!components.length && <p className="hint">No components yet. Generate one above or click ＋ New.</p>}
    </>}
  </>;
}

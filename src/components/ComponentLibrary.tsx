import { useEffect, useRef, useState } from 'react';
import type { DrawingComponent } from '../engine/types';
import { generateComponent, getAgents, type Provider } from '../store/generation';
import { COMPONENT_DRAG } from '../engine/components';

interface Props {
  components: DrawingComponent[];
  draft?: DrawingComponent;
  onNew: () => void;
  onOpen: (component: DrawingComponent) => void;
  onPlace: (component: DrawingComponent) => void;
  onGenerate: (component: DrawingComponent) => void;
  onBusy: (busy: boolean) => void;
}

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

  return <section className="library">
    <div className="row"><h2>Component library</h2><button onClick={onNew} disabled={busy || !!draft}>+ New component</button></div>
    <div className="libraryCards">
      {components.map((c) => <article key={c.id} draggable={!draft && !busy} onDragStart={(e) => {
        e.dataTransfer.setData(COMPONENT_DRAG, c.id); e.dataTransfer.effectAllowed = 'copy';
      }}>
        <strong>{c.name}</strong><span className="hint">{c.elements.length} parts · {c.size.join(' × ')}</span>
        <div className="row"><button disabled={busy || !!draft} onClick={() => onOpen(c)}>Edit</button>
          <button disabled={!!draft || busy} onClick={() => onPlace(c)}>Add to scene</button></div>
      </article>)}
      {!components.length && <p className="hint">Create or generate a component, save it, then drag it onto a scene.</p>}
    </div>
    <h2>{draft ? 'Refine this component with AI' : 'Generate a component'}</h2>
    <label>Agent<select value={provider} disabled={busy} onChange={(e) => setProvider(e.target.value as Provider)}>
      <option value="codex">Codex{agents ? agents.codex ? ' · installed' : ' · unavailable' : ''}</option>
      <option value="claude">Claude Code{agents ? agents.claude ? ' · installed' : ' · unavailable' : ''}</option>
    </select></label>
    <label>Description<textarea className="captionInput" value={prompt} disabled={busy} maxLength={8000}
      placeholder={draft ? 'Change the label and add an orange arrow…' : 'A hand-drawn DNS server with three status lights…'}
      onChange={(e) => setPrompt(e.target.value)} /></label>
    <div className="row"><button className="primary" disabled={busy || !prompt.trim() || agents?.[provider] === false}
      onClick={() => void generate()}>{busy ? 'Generating…' : draft ? 'Generate revision' : 'Generate component'}</button>
      {busy && <button onClick={() => abort.current?.abort()}>Cancel generation</button>}</div>
    <p className="hint">Uses your local agent sign-in and its usage limits. Generated parts open as an editable draft.</p>
    <div className="error" role="status">{error || (busy ? 'Waiting for the agent. This can take a few minutes.' : '')}</div>
  </section>;
}

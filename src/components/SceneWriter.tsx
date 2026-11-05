import { useEffect, useRef, useState } from 'react';
import type { DrawingComponent, Project, SceneElement } from '../engine/types';
import { insertScene, scriptOf, type ScriptScene } from '../engine/lesson';
import { getAgents, sketchLesson, writeScene, type Provider } from '../store/generation';
import { Button, Card, Segmented, Stepper } from './ui';
import { Variant } from './variant';

const WORDS_PER_SECOND = 2.5;
const LENGTH_STEP_S = 1;
const MIN_LENGTH_S = 3;
const MAX_LENGTH_S = 60;
export const SCENE_WRITER_ID = 'scene-writer';

const AGENTS: { value: Provider; label: string }[] = [
  { value: 'claude', label: 'Claude Code' },
  { value: 'codex', label: 'ChatGPT' },
];

const Work = { Idle: 'idle', Write: 'write', Sketch: 'sketch' } as const;
type Work = typeof Work[keyof typeof Work];

interface Props {
  project: Project;
  components: DrawingComponent[];
  sceneIndex: number;
  onBusy: (busy: boolean) => void;
  onProject: (project: Project) => void;
  onGoScene: (index: number) => void;
}

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

// One new scene with AI, written to fit the rest of the video:
//   what it covers + where -> [Write scene] -> edit the words -> [Add & sketch] or [Add words only]
export function SceneWriter({ project, components, sceneIndex, onBusy, onProject, onGoScene }: Props) {
  const [prompt, setPrompt] = useState('');
  // Picked position; until then, right after the open scene.
  const [at, setAt] = useState<number | null>(null);
  const [writer, setWriter] = useState<Provider>('claude');
  const [sketcher, setSketcher] = useState<Provider>('codex');
  const [agents, setAgents] = useState<Record<Provider, boolean> | null>(null);
  const [draft, setDraft] = useState<ScriptScene | null>(null);
  const [work, setWork] = useState<Work>(Work.Idle);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);

  // Agents take minutes; insert into the project as it is by then.
  const latest = useRef(project);
  useEffect(() => { latest.current = project; }, [project]);
  useEffect(() => {
    void getAgents().then(setAgents).catch((e: Error) => setError(e.message));
    return () => { abort.current?.abort(); };
  }, []);

  const position = Math.min(at ?? sceneIndex + 1, project.scenes.length);

  async function run(kind: Work, task: (signal: AbortSignal) => Promise<void>) {
    const controller = new AbortController();
    abort.current = controller;
    setWork(kind); onBusy(true); setError('');
    try { await task(controller.signal); }
    catch (e) { setError(controller.signal.aborted ? 'Cancelled. Nothing was changed.' : (e as Error).message); }
    finally { setWork(Work.Idle); onBusy(false); abort.current = null; }
  }

  function write() {
    void run(Work.Write, async (signal) => { setDraft(await writeScene(writer, prompt.trim(), scriptOf(project), position, signal)); });
  }

  // Insert the reviewed words (and drawings) into the project as it is now, and open the new scene.
  function insert(words: ScriptScene, drawings: SceneElement[] = []) {
    const at = Math.min(position, latest.current.scenes.length);
    onProject(insertScene(latest.current, at, words, drawings));
    onGoScene(at);
    setDraft(null); setPrompt(''); setAt(null);
  }

  function sketchAndAdd() {
    if (!draft) { return; }
    const id = project.id;
    void run(Work.Sketch, async (signal) => {
      const [drawings] = await sketchLesson(sketcher, { name: project.name, scenes: [draft] }, components, signal);
      if (latest.current.id !== id) { throw new Error('You switched projects, so the scene was not added.'); }
      insert(draft, drawings);
    });
  }

  const busy = work !== Work.Idle;
  const agentOptions = AGENTS.map((a) => ({ ...a, disabled: busy || agents?.[a.value] === false }));
  const picker = (text: string, value: Provider, onChange: (p: Provider) => void) =>
    <div className="field"><span className="fieldLabel">{text}</span>
      <Segmented label={text} options={agentOptions} value={value} onChange={onChange} /></div>;
  const edit = (patch: Partial<ScriptScene>) => setDraft(draft && { ...draft, ...patch });
  // The scene after the new one may draw on top of the scene before it.
  const next = project.scenes[position];
  const spoken = draft ? words(draft.narration) / WORDS_PER_SECOND : 0;

  return <Card title={<span id={SCENE_WRITER_ID}>✦ Add a scene with AI</span>}>
    <textarea className="textarea" rows={3} aria-label="New scene prompt" value={prompt} disabled={busy} maxLength={8000}
      placeholder="Explain why the territories rely on federal money, with a simple pie chart"
      onChange={(e) => setPrompt(e.target.value)} />
    <label className="field"><span className="fieldLabel">Where</span>
      <select className="select" aria-label="New scene position" value={position} disabled={busy} onChange={(e) => setAt(Number(e.target.value))}>
        <option value={0}>At the start</option>
        {project.scenes.map((s, i) => <option key={i} value={i + 1}>After scene {i + 1} · {s.title || s.caption}</option>)}
      </select></label>
    {picker('Written by', writer, setWriter)}
    <Button variant={draft ? Variant.Ghost : Variant.Primary} className="wide" disabled={busy || !prompt.trim() || agents?.[writer] === false}
      onClick={write}>✦ {draft ? 'Write again' : 'Write scene'}</Button>
    <span className="hint">The AI reads the whole video so the new scene fits between its neighbours. You review the words before anything is added.</span>

    {draft && <div className="well">
      <input className="input" aria-label="New scene title" value={draft.title} disabled={busy} onChange={(e) => edit({ title: e.target.value })} />
      <label className="field"><span className="fieldLabel">Caption on screen</span>
        <input className="input" value={draft.caption} disabled={busy} onChange={(e) => edit({ caption: e.target.value })} /></label>
      <label className="field"><span className="fieldLabel">Narration</span>
        <textarea className="textarea" rows={4} value={draft.narration} disabled={busy} onChange={(e) => edit({ narration: e.target.value })} /></label>
      <Stepper label="Length" value={`${draft.duration.toFixed(1)}s`}
        onDec={() => edit({ duration: Math.max(MIN_LENGTH_S, draft.duration - LENGTH_STEP_S) })}
        onInc={() => edit({ duration: Math.min(MAX_LENGTH_S, draft.duration + LENGTH_STEP_S) })} />
      <span className={spoken > draft.duration ? 'error' : 'hint'}>{words(draft.narration)} words ≈ {spoken.toFixed(1)}s spoken</span>
      {next?.inherit && <span className="hint">Scene {position + 1} keeps the drawings of the scene before it, so it will build on this new scene.</span>}
      {picker('Sketched by', sketcher, setSketcher)}
      <div className="btnRow">
        <Button variant={Variant.Primary} disabled={busy || agents?.[sketcher] === false} onClick={sketchAndAdd}>✦ Add &amp; sketch</Button>
        <Button variant={Variant.Ghost} disabled={busy} onClick={() => draft && insert(draft)}>Add words only</Button>
        <Button variant={Variant.Text} disabled={busy} onClick={() => setDraft(null)}>Discard</Button>
      </div>
    </div>}

    {busy && <>
      <p>{work === Work.Write ? 'Writing the scene…' : 'Sketching the new scene… this can take a few minutes.'}</p>
      <Button variant={Variant.Text} onClick={() => abort.current?.abort()}>Cancel</Button>
    </>}
    <div className="error" role="status">{error}</div>
  </Card>;
}

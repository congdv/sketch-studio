import { useEffect, useRef, useState } from 'react';
import type { DrawingComponent, Project, Scene } from '../engine/types';
import { applyScript, applySketch, scriptOf } from '../engine/lesson';
import { sceneDuration } from '../engine/timeline';
import { getAgents, sketchLesson, writeScript, type Provider } from '../store/generation';
import { Button, Card, Segmented, Stepper } from './ui';
import { Variant } from './variant';

const WORDS_PER_SECOND = 2.5;
const MS_PER_SECOND = 1000;
const LENGTH_STEP_MS = 1000;
const MIN_LENGTH_MS = 3000;
const MAX_LENGTH_MS = 60000;
const MAX_TOTAL_MS = 180000;
const NEW_SCENE: Scene = { title: 'New scene', caption: '', narration: '', duration: 8000, elements: [] };

const AGENTS: { value: Provider; label: string }[] = [
  { value: 'claude', label: 'Claude Code' },
  { value: 'codex', label: 'ChatGPT' },
];

// What the agent is busy with, if anything.
const Work = { Idle: 'idle', Script: 'script', Sketch: 'sketch' } as const;
type Work = typeof Work[keyof typeof Work];

interface Props {
  project: Project;
  components: DrawingComponent[];
  onBusy: (busy: boolean) => void;
  onProject: (project: Project) => void;
}

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
const label = (p: Provider) => AGENTS.find((a) => a.value === p)?.label ?? p;

// AI for the open project, in two steps. Everything is saved into the project as it happens.
//   topic -> [Write script] -> edit / [Rewrite] -> [Sketch it] -> drawings in each scene
// The user approves the words first; sketching never changes them.
export function LessonWizard({ project, components, onBusy, onProject }: Props) {
  // Each step can use a different agent, e.g. Claude writes, Codex sketches.
  const [writer, setWriter] = useState<Provider>('claude');
  const [sketcher, setSketcher] = useState<Provider>('codex');
  const [agents, setAgents] = useState<Record<Provider, boolean> | null>(null);
  const [topic, setTopic] = useState('');
  const [instruction, setInstruction] = useState('');
  const [work, setWork] = useState<Work>(Work.Idle);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);

  // Agents take minutes; apply results to the project as it is by then.
  const latest = useRef(project);
  useEffect(() => { latest.current = project; }, [project]);

  useEffect(() => {
    void getAgents().then(available => {
      setAgents(available);
      if (!available.claude && available.codex) { setWriter('codex'); }
      if (!available.codex && available.claude) { setSketcher('claude'); }
    }).catch((e: Error) => setError(e.message));
    return () => { abort.current?.abort(); };
  }, []);

  // Run one agent call with busy state, cancel and error handling.
  async function run(kind: Work, task: (signal: AbortSignal) => Promise<void>) {
    const controller = new AbortController();
    abort.current = controller;
    setWork(kind); onBusy(true); setError('');
    try { await task(controller.signal); }
    catch (e) { setError(controller.signal.aborted ? 'Cancelled. Nothing was changed.' : (e as Error).message); }
    finally { setWork(Work.Idle); onBusy(false); abort.current = null; }
  }

  // Apply a result only if the same project is still open.
  function apply(id: string, change: (p: Project) => Project) {
    if (latest.current.id !== id) { throw new Error('You switched projects, so the result was not applied.'); }
    onProject(change(latest.current));
  }

  const hasWords = project.scenes.some((s) => (s.narration ?? '').trim());
  const drawnScenes = project.scenes.filter((s) => s.elements.length).length;

  function draft(prompt: string) {
    if (hasWords && !window.confirm('Replace this project\'s script? Drawings stay in their scenes.')) { return; }
    const id = project.id;
    void run(Work.Script, async (signal) => {
      const script = await writeScript(writer, prompt, signal);
      apply(id, (p) => applyScript(p, script));
    });
  }

  function rewrite() {
    const id = project.id;
    void run(Work.Script, async (signal) => {
      const script = await writeScript(writer, instruction, signal, scriptOf(project));
      apply(id, (p) => applyScript(p, script));
      setInstruction('');
    });
  }

  function sketch() {
    if (drawnScenes && !window.confirm(`Replace the drawings in ${drawnScenes} scene${drawnScenes > 1 ? 's' : ''}?`)) { return; }
    const id = project.id;
    void run(Work.Sketch, async (signal) => {
      const drawings = await sketchLesson(sketcher, scriptOf(project), components, signal);
      apply(id, (p) => applySketch(p, drawings));
    });
  }

  function setScene(index: number, patch: Partial<Scene>) {
    onProject({ ...project, scenes: project.scenes.map((s, i) => i === index ? { ...s, ...patch } : s) });
  }

  function removeScene(index: number) {
    if (project.scenes[index].elements.length && !window.confirm('This scene has drawings. Remove it anyway?')) { return; }
    onProject({ ...project, scenes: project.scenes.filter((_, i) => i !== index) });
  }

  const busy = work !== Work.Idle;
  const agentOptions = AGENTS.map((a) => ({ ...a, disabled: busy || agents?.[a.value] === false,
    title: a.value === 'codex' ? 'ChatGPT through the Codex CLI' : undefined }));
  const missing = (p: Provider) => agents?.[p] === false;
  const picker = (text: string, value: Provider, onChange: (p: Provider) => void) =>
    <div className="field"><span className="fieldLabel">{text}</span>
      <Segmented label={text} options={agentOptions} value={value} onChange={onChange} /></div>;
  const total = project.scenes.reduce((sum, s) => sum + sceneDuration(s), 0);

  return <>
    <div>
      <div className="panelSub">{hasWords ? 'Step 2 of 2 · check the words, then sketch' : 'Step 1 of 2 · write the script'}</div>
      <h2 className="panelTitle">Generate in Studio · {project.name}</h2>
    </div>

    <Card title={hasWords ? 'Write a new script' : 'What is it about?'}>
      <textarea className="textarea" rows={3} aria-label="Lesson topic" value={topic} disabled={busy} maxLength={8000}
        placeholder="How do bees find flowers?" onChange={(e) => setTopic(e.target.value)} />
      {picker('Script written by', writer, setWriter)}
      <Button variant={hasWords ? Variant.Ghost : Variant.Primary} className="wide" disabled={busy || missing(writer) || !topic.trim()}
        onClick={() => draft(topic.trim())}>✦ Write script</Button>
      <span className="hint">Scenes, captions and narration go straight into this project. Review them before anything is drawn.</span>
    </Card>

    {hasWords && <>
      <span className={total > MAX_TOTAL_MS ? 'error' : 'hint'}>
        {project.scenes.length} scenes · {(total / MS_PER_SECOND).toFixed(0)}s total{total > MAX_TOTAL_MS ? ' · over 3 minutes' : ''}</span>

      {project.scenes.map((s, i) => {
        const length = sceneDuration(s);
        const spoken = words(s.narration ?? '') / WORDS_PER_SECOND;
        return <Card key={i} title={`Scene ${i + 1}`} action={project.scenes.length > 1 &&
          <button type="button" className="btn btn-text btn-danger" disabled={busy} onClick={() => removeScene(i)}>Remove</button>}>
          <input className="input" aria-label={`Scene ${i + 1} title`} value={s.title ?? ''} disabled={busy} onChange={(e) => setScene(i, { title: e.target.value })} />
          <label className="field"><span className="fieldLabel">Caption on screen</span>
            <input className="input" value={s.caption} disabled={busy} onChange={(e) => setScene(i, { caption: e.target.value })} /></label>
          <label className="field"><span className="fieldLabel">Narration</span>
            <textarea className="textarea" rows={4} value={s.narration ?? ''} disabled={busy} onChange={(e) => setScene(i, { narration: e.target.value })} /></label>
          <div className="grid2">
            <Stepper label="Length" value={`${(length / MS_PER_SECOND).toFixed(1)}s`}
              onDec={() => setScene(i, { duration: Math.max(MIN_LENGTH_MS, length - LENGTH_STEP_MS) })}
              onInc={() => setScene(i, { duration: Math.min(MAX_LENGTH_MS, length + LENGTH_STEP_MS) })} />
            <span className={spoken * MS_PER_SECOND > length ? 'error' : 'hint'}>
              {words(s.narration ?? '')} words ≈ {spoken.toFixed(1)}s spoken{s.elements.length ? ` · ${s.elements.length} shapes` : ''}</span>
          </div>
        </Card>;
      })}
      <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => onProject({ ...project, scenes: [...project.scenes, NEW_SCENE] })}>＋ Add scene</button>

      <Card title="Rewrite with AI">
        <textarea className="textarea" rows={2} aria-label="Rewrite instruction" value={instruction} disabled={busy}
          placeholder="Make it shorter and friendlier, add a scene about John McCrae" onChange={(e) => setInstruction(e.target.value)} />
        {picker('Rewritten by', writer, setWriter)}
        <Button variant={Variant.Ghost} disabled={busy || missing(writer) || !instruction.trim()} onClick={rewrite}>✦ Rewrite script</Button>
      </Card>

      <Card title="Sketch the scenes">
        {picker('Sketched by', sketcher, setSketcher)}
        <Button variant={Variant.Primary} className="wide" disabled={busy || missing(sketcher)} onClick={sketch}>✦ Sketch it</Button>
        <span className="hint">Draws every scene and times shapes to the narration{components.length
          ? `, reusing your ${components.length} library components where they fit` : ''}.</span>
      </Card>
    </>}

    {busy && <Card>
      <p>{work === Work.Script ? `${label(writer)} is writing the script…` : `${label(sketcher)} is sketching every scene… this can take several minutes.`}</p>
      <Button variant={Variant.Text} onClick={() => abort.current?.abort()}>Cancel</Button>
    </Card>}
    <div className="error" role="status">{error}</div>
  </>;
}

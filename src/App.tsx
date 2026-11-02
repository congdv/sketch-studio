import { useCallback, useEffect, useRef, useState } from "react";
import { Controls } from "./components/Controls";
import { JsonEditor } from "./components/JsonEditor";
import { ProjectBar } from "./components/ProjectBar";
import { SceneTabs } from "./components/SceneTabs";
import { StageView } from "./components/StageView";
import { BadgeMode } from "./components/badgeMode";
import { PenPanel } from "./components/PenPanel";
import { strokeToPath } from "./engine/stroke";
import { elementOrder } from "./engine/timeline";
import { Inspector } from './components/Inspector';
import { moveElement } from './engine/geometry';
import { TEMPLATES } from "./engine/templates";
import { type Stage } from "./engine/stage";
import { usePlayback } from './components/usePlayback';
import { NarrationPanel } from './components/NarrationPanel';
import { ExportPanel } from './components/ExportPanel';
import { AnimationControls } from './components/AnimationControls';
import { BackgroundMusicPanel } from './components/BackgroundMusicPanel';
import type { ElementType, Project, SceneElement } from "./engine/types";
import { loadProjects, newProject, saveProjects, loadCurrentId, saveCurrentId } from "./store/projects";
import { ComponentLibrary } from './components/ComponentLibrary';
import { parseComponent, placeComponent, syncComponent } from './engine/components';
import { loadComponents, saveComponents } from './store/components';
import type { DrawingComponent, Point } from './engine/types';


const DEFAULT_PEN_WIDTH = 3;

export default function App() {
  const [projects, setProjects] = useState<Project[]>(loadProjects);
  const [currentId, setCurrentId] = useState(() => loadCurrentId(projects));
  const [sceneIndex, setSceneIndex] = useState(0);
  const [recording, setRecording] = useState(false);
  const [elType, setElType] = useState<ElementType>("rect");
  const [selected, setSelected] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [components, setComponents] = useState<DrawingComponent[]>(loadComponents);
  const [draft, setDraft] = useState<Project | null>(null);
  const [generationBusy, setGenerationBusy] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [badgeMode, setBadgeMode] = useState<BadgeMode>(BadgeMode.Off);
  const [penOn, setPenOn] = useState(false);
  const [penColor, setPenColor] = useState('ink');
  const [penWidth, setPenWidth] = useState(DEFAULT_PEN_WIDTH);
  const [lastStroke, setLastStroke] = useState<{ key: string; index: number } | null>(null);
  const returnScene = useRef(0);
  const stage = useRef<Stage | null>(null);
  const [mediaOwner,setMediaOwner]=useState<'narration'|'music'|null>(null);
  const mediaBusy=mediaOwner!==null;

  const project = draft ?? projects.find((p) => p.id === currentId) ?? projects[0];
  const drawing = draft ? { id: draft.id, name: draft.name, size: draft.size,
    elements: draft.scenes[0].elements,animation:draft.componentAnimation } as DrawingComponent : undefined;

  const onPreview=useCallback((index:number|null,active:boolean)=>{
    if(index!==null){setSceneIndex(index);}setPreviewing(active);
  },[]);
  const playback=usePlayback(project,stage,onPreview);

  useEffect(() => saveProjects(projects), [projects]);
  useEffect(() => saveCurrentId(currentId), [currentId]);

  // Stage gets the project on change; edits redraw statically.
  const onReady = useCallback((s: Stage) => {
    stage.current = s;
  }, []);

  // First draw animates; later edits redraw statically.
  const firstDraw = useRef(true);

  useEffect(() => {
    stage.current?.setProject(project);
    stage.current?.show(Math.min(sceneIndex, project.scenes.length - 1), firstDraw.current);
    firstDraw.current = false;
    // Only project changes redraw; scene navigation is handled in goTo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  function updateProject(next: Project) {
    playback.stop();
    setPreviewing(false);
    if (draft) { setDraft(next); return; }
    setProjects((list) => list.map((p) => (p.id === next.id ? next : p)));
    setSceneIndex((i) => Math.min(i, next.scenes.length - 1));
  }

  function openComponent(c: DrawingComponent) {
    if (!draft) { returnScene.current = sceneIndex; }
    playback.stop();
    setPreviewing(false); setSelected(null); setSceneIndex(0);
    setSaveError('');
    setDraft({ id: c.id, name: c.name, size: c.size, componentAnimation:c.animation, scenes: [{ caption: '', elements: structuredClone(c.elements) }] });
  }

  function closeComponent() {
    playback.stop(); setPreviewing(false); setSelected(null);
    setDraft(null); setSceneIndex(returnScene.current); setLibraryOpen(false);
  }

  function saveComponent() {
    if (!drawing) { return; }
    try {
      const c = parseComponent(drawing);
      const next = components.some((item) => item.id === c.id)
        ? components.map((item) => item.id === c.id ? c : item) : [...components, c];
      saveComponents(next);
      setComponents(next);
      setProjects((list) => list.map((p) => syncComponent(p, c)));
      closeComponent();
      setLibraryOpen(true);
    } catch (e) { setSaveError((e as Error).message); }
  }

  function addComponent(c: DrawingComponent, point: Point = [80, 180]) {
    const scene = project.scenes[sceneIndex];
    const instance = placeComponent(c, point);
    updateProject({ ...project, scenes: project.scenes.map((s, i) => i === sceneIndex
      ? { ...s, elements: [...s.elements, instance] } : s) });
    setSelected(scene.elements.length);
  }

  function goTo(i: number) {
    const clamped = Math.min(project.scenes.length - 1, Math.max(0, i));
    playback.stop();
    setPreviewing(false);
    setSelected(null);
    setSceneIndex(clamped);
    const entry=playback.timeline.scenes[clamped];
    playback.play(entry.offset,entry.offset+entry.duration);
  }

  function playAll() {
    setSelected(null);playback.play(0);
  }

  function selectElement(index: number | null) {
    playback.stop();
    setPreviewing(false);
    stage.current?.show(sceneIndex, false);
    setSelected(index);
  }

  function updateElement(index: number, element: SceneElement) {
    const scenes = project.scenes.map((scene, i) => i === sceneIndex
      ? { ...scene, elements: scene.elements.map((el, j) => j === index ? element : el) } : scene);
    updateProject({ ...project, scenes });
  }

  function deleteElement() {
    const scenes = project.scenes.map((scene, i) => i === sceneIndex
      ? { ...scene, elements: scene.elements.filter((_, j) => j !== selected) } : scene);
    updateProject({ ...project, scenes });
    setSelected(null);
  }

  function duplicateElement() {
    if (selected === null) { return; }
    const scene = project.scenes[sceneIndex];
    const copy = moveElement(scene.elements[selected], 20, 20);
    updateProject({ ...project, scenes: project.scenes.map((s, i) => i === sceneIndex
      ? { ...s, elements: [...s.elements, copy] } : s) });
    setSelected(scene.elements.length);
  }

  function addScene() {
    const scenes = [...project.scenes, { inherit: true, caption: "New scene", elements: [] }];
    updateProject({ ...project, scenes });
    setSceneIndex(scenes.length - 1);
    setSelected(null);
  }

  function addStroke(points: Point[]) {
    const el = strokeToPath(points, { color: penColor, width: penWidth });
    if (!el) { return; }

    const index = project.scenes[sceneIndex].elements.length;
    updateProject({ ...project, scenes: project.scenes.map((s, i) => i === sceneIndex
      ? { ...s, elements: [...s.elements, el] } : s) });
    setLastStroke({ key: sceneKey, index });
    setSelected(index);
  }

  function undoStroke() {
    if (!canUndoStroke || !lastStroke) { return; }
    updateProject({ ...project, scenes: project.scenes.map((s, i) => i === sceneIndex
      ? { ...s, elements: s.elements.filter((_, j) => j !== lastStroke.index) } : s) });
    setLastStroke(null);
    setSelected(null);
  }

  function addElement() {
    const scenes = project.scenes.map((s, i) =>
      i === sceneIndex ? { ...s, elements: [...s.elements, structuredClone(TEMPLATES[elType])] } : s,
    );
    updateProject({ ...project, scenes });
    selectElement(project.scenes[sceneIndex].elements.length);
  }

  function createProject() {
    playback.stop();
    setPreviewing(false);
    setSelected(null);
    const p = newProject(`Project ${projects.length + 1}`);
    setProjects([...projects, p]);
    setCurrentId(p.id);
    setSceneIndex(0);
  }

  function deleteProject() {
    playback.stop();
    setPreviewing(false);
    setSelected(null);
    const rest = projects.filter((p) => p.id !== project.id);
    setProjects(rest);
    setCurrentId(rest[0].id);
    setSceneIndex(0);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName;
      if (['TEXTAREA', 'INPUT', 'SELECT', 'BUTTON'].includes(tag)) {
        return;
      }
      if (generationBusy||mediaBusy) { return; }

      if (e.key === "Escape") {
        setRecording(false);
        return;
      }
      if (e.key === " " || e.key === "ArrowRight") {
        if (draft) { return; }
        e.preventDefault();
        goTo(sceneIndex + 1);
        return;
      }
      if (e.key === "ArrowLeft") {
        if (draft) { return; }
        goTo(sceneIndex - 1);
        return;
      }
      if (e.key.toLowerCase() === "r") {
        goTo(sceneIndex);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const ratio = `${project.size[0]} / ${project.size[1]}`;
  const sceneKey = `${draft ? 'component' : 'project'}:${project.id}:${sceneIndex}`;
  const sceneElements = project.scenes[sceneIndex].elements;
  const canUndoStroke = lastStroke?.key === sceneKey && lastStroke.index === sceneElements.length - 1;

  return (
    <div className={recording ? "app record" : "app"}>
      <div className="stageWrap">
        <StageView ratio={ratio} onReady={onReady} size={project.size}
          sceneKey={sceneKey} pen={penOn ? { color: penColor, width: penWidth } : null} onStroke={addStroke}
          elements={project.scenes[sceneIndex].elements} selected={selected}
          marks={elementOrder(project.scenes[sceneIndex])} badgeMode={badgeMode}
          editing={!recording && !previewing && !generationBusy && !mediaBusy} onSelect={selectElement} onMove={updateElement}
          onDropComponent={draft ? undefined : (id, point) => {
            const c = components.find((item) => item.id === id);
            if (c) { addComponent(c, point); }
          }} />
      </div>

      {!recording && (
        <aside className="panel">
          <h1>Sketch Studio</h1>
          <fieldset disabled={generationBusy||mediaBusy} className="editorFields">
          <div className="row"><button onClick={() => setLibraryOpen(!libraryOpen)}>{libraryOpen ? 'Hide components' : 'Components & AI'}</button>
            {draft && <strong>Component editor</strong>}</div>
          {draft ? <>
            <label>Component name<input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
            <div className="fields">
              <label>Canvas width<input type="number" min="1" max="4000" value={draft.size[0]} onChange={(e) => {
                const n = e.target.valueAsNumber;
                if (Number.isFinite(n) && n >= 1 && n <= 4000) { setDraft({ ...draft, size: [n, draft.size[1]] }); }
              }} /></label>
              <label>Canvas height<input type="number" min="1" max="4000" value={draft.size[1]} onChange={(e) => {
                const n = e.target.valueAsNumber;
                if (Number.isFinite(n) && n >= 1 && n <= 4000) { setDraft({ ...draft, size: [draft.size[0], n] }); }
              }} /></label>
            </div>
            <div className="row"><button className="primary" onClick={saveComponent}>Save component & return</button>
              <button onClick={closeComponent}>Discard draft</button></div>
            <AnimationControls animation={draft.componentAnimation} onChange={componentAnimation=>setDraft({...draft,componentAnimation})}/>
            <p className="hint">Edit each part below. Saving updates this component in all scenes while keeping its placement.</p>
            <div className="error" role="status">{saveError}</div>
          </> : <ProjectBar
            projects={projects}
            currentId={project.id}
            onSelect={(id) => {
              playback.stop(); setPreviewing(false); setSelected(null);
              setCurrentId(id); setSceneIndex(0);
            }}
            onCreate={createProject}
            onRename={(name) => updateProject({ ...project, name })}
            onDelete={deleteProject}
          />}
          {!draft && <Controls
            onPrev={() => goTo(sceneIndex - 1)}
            onNext={() => goTo(sceneIndex + 1)}
            onReplay={() => goTo(sceneIndex)}
            onPlayAll={playAll}
            onRecord={() => setRecording(true)}
          />}
          <label>Order badges
            <select value={badgeMode} onChange={(e) => setBadgeMode(e.target.value as BadgeMode)}>
              <option value={BadgeMode.Off}>Off</option>
              <option value={BadgeMode.Order}>Order (1, 2, 3)</option>
              <option value={BadgeMode.OrderTime}>Order + start time</option>
            </select>
          </label>
          <div className="hint">Keys: space/→ next · ← prev · R replay · Esc leave record mode</div>
          {previewing && <button onClick={() => selectElement(null)}>Stop playback & edit</button>}
          {!draft&&<section className="timelinePanel">
            <label>Timeline · {(playback.time/1000).toFixed(1)} / {(playback.timeline.duration/1000).toFixed(1)}s
              <input aria-label="Timeline position" type="range" min="0" max={playback.timeline.duration} step="33" value={playback.time}
                onChange={e=>{setSelected(null);playback.seek(Number(e.target.value));}}/>
            </label>
            <div className="row"><button onClick={()=>playback.active?playback.stop():playback.play()}>{playback.active?'Pause timeline':'Play from here'}</button>
              <button onClick={()=>{playback.stop();stage.current?.show(sceneIndex,false);}}>Back to editing</button></div>
            <div className="error">{playback.error}</div>
          </section>}
          {!draft && <SceneTabs count={project.scenes.length} active={sceneIndex} onSelect={goTo} onAdd={addScene} />}
          <div className="row">
            <select value={elType} onChange={(e) => setElType(e.target.value as ElementType)}>
              {Object.keys(TEMPLATES).map((t) => <option key={t}>{t}</option>)}
            </select>
            <button onClick={addElement}>+ Add to scene</button>
          </div>
          <PenPanel on={penOn} color={penColor} width={penWidth} canUndo={canUndoStroke}
            onToggle={() => setPenOn(!penOn)} onColor={setPenColor} onWidth={setPenWidth} onUndo={undoStroke} />
          <p className="hint">Click a shape to select; drag to move. Drag a point to reshape; double-click a line to add a point, a point to remove it. Inherited shapes are edited in their original scene.</p>
          <Inspector scene={project.scenes[sceneIndex]} selected={selected} onSelect={selectElement}
            mode={draft ? 'component' : 'scene'}
            onEditComponent={(id) => {
              const c = components.find((item) => item.id === id);
              if (c) { openComponent(c); }
            }}
            onElement={updateElement} onDelete={deleteElement} onDuplicate={duplicateElement}
            onScene={(scene) => updateProject({ ...project, scenes: project.scenes.map((s, i) => i === sceneIndex ? scene : s) })} />
          <details><summary>Advanced JSON editor</summary>
            <JsonEditor key={`${draft ? 'component' : 'project'}:${project.id}`} project={project} onChange={(next) => { setSelected(null); updateProject(next); }} />
          </details>
          </fieldset>
          {!draft&&<fieldset className="editorFields" disabled={generationBusy||mediaOwner==='music'}><NarrationPanel key={`${project.id}:${sceneIndex}`} scene={project.scenes[sceneIndex]}
            onBusy={busy=>{if(busy){playback.stop();}setMediaOwner(owner=>busy?'narration':owner==='narration'?null:owner);}}
            onChange={scene=>updateProject({...project,scenes:project.scenes.map((s,i)=>i===sceneIndex?scene:s)})}/></fieldset>}
          {!draft&&<fieldset className="editorFields" disabled={generationBusy||mediaOwner==='narration'}><BackgroundMusicPanel key={project.id} music={project.music}
            onBusy={busy=>{if(busy){playback.stop();}setMediaOwner(owner=>busy?'music':owner==='music'?null:owner);}}
            onChange={music=>updateProject({...project,music})}/></fieldset>}
          {!draft&&<fieldset className="editorFields" disabled={generationBusy||mediaBusy}><ExportPanel key={project.id} project={project} duration={playback.timeline.duration}/></fieldset>}

          <div hidden={!libraryOpen}>
            <fieldset className="editorFields" disabled={mediaBusy}>
            <ComponentLibrary components={components} draft={drawing} onBusy={(busy) => {
              if (busy) { playback.stop(); setPreviewing(false); stage.current?.show(sceneIndex, false); }
              setGenerationBusy(busy);
            }}
              onNew={() => { openComponent({ id: crypto.randomUUID(), name: 'New component', size: [400, 400], elements: [] }); }}
              onOpen={openComponent} onPlace={addComponent} onGenerate={(c) => { openComponent(c); }} />
            </fieldset>
          </div>
        </aside>
      )}
    </div>
  );
}

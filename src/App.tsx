import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { JsonEditor } from "./components/JsonEditor";
import { ProjectMenu } from "./components/ProjectMenu";
import { StageView } from "./components/StageView";
import { BadgeMode } from "./components/badgeMode";
import { PenPanel } from "./components/PenPanel";
import { FillPanel } from "./components/FillPanel";
import type { Pattern } from "./components/FillPattern";
import { regionAt } from "./engine/region";
import { DEFAULT_ANGLE, DEFAULT_GAP, FillStyle } from "./engine/hatch";
import { strokeToPath } from "./engine/stroke";
import { appendTimed, appearTogether, shiftTiming, elementAnimations, elementOrder, fitScene, retime, sceneDuration } from "./engine/timeline";
import { moveElement, restyle } from './engine/geometry';
import { FIGURE_TEMPLATE, TEMPLATES } from "./engine/templates";
import { type Stage } from "./engine/stage";
import { usePlayback } from './components/usePlayback';
import { playStart } from './engine/playFrom';
import { NarrationPanel } from './components/NarrationPanel';
import { ExportPanel } from './components/ExportPanel';
import { BackgroundMusicPanel } from './components/BackgroundMusicPanel';
import { SoundEffectsPanel } from './components/SoundEffectsPanel';
import { SceneSoundsPanel } from './components/SceneSoundsPanel';
import { componentDraft, draftDrawing } from './engine/componentDraft';
import { SubtitlesPanel } from './components/SubtitlesPanel';
import type { ElementType, Project, Scene, SceneElement, ShapeElement } from "./engine/types";
import { newProject } from "./store/projects";
import { SaveState, startSaving, type Studio } from './store/studio';
import { ComponentLibrary } from './components/ComponentLibrary';
import { componentVariant, saveCopy, sceneParts, groupComponent, parseComponent, partsOf, placeComponent, replaceParts, shapesInside } from './engine/components';
import { RefineParts } from './components/RefineParts';
import { GroupPanel } from './components/GroupPanel';
import { PasteSvg } from './components/PasteSvg';
import { groupMembers, groupName, groupParts, insertParts, ungroupParts } from './engine/groups';
import { LibraryPicker } from './components/LibraryPicker';
import { CuePanel } from './components/CuePanel';
import { VoiceEditor } from './components/VoiceEditor';
import { VoiceSetupPanel } from './components/VoiceSetupPanel';
import { parseVoiceLibrary, voiceFor } from './engine/voice';
import { loadVoices, saveVoices } from './store/voice';
import type { VoiceLibrary } from './engine/types';
import { useComponentPlay } from './components/useComponentPlay';
import type { Cue, DrawingComponent, Point } from './engine/types';
import { shiftCues } from './engine/subtitles';
import { Mode, Tool } from './components/tool';
import { Header } from './components/Header';
import { ToolRail } from './components/ToolRail';
import { ScenePanel } from './components/ScenePanel';
import { ShapePanel } from './components/ShapePanel';
import { highlightFor } from './engine/highlight';
import { cameraAt, fitCameraKey } from './engine/camera';
import { canMorph, morphInto, splitMorph } from './engine/morph';
import { ShapeList } from './components/ShapeList';
import { MotionCard } from './components/MotionCard';
import { Timeline } from './components/Timeline';
import { ChatDraft } from './components/ChatDraft';
import { LessonWizard } from './components/LessonWizard';
import { SCENE_WRITER_ID, SceneWriter } from './components/SceneWriter';
import { addBlankScene, removeScene } from './engine/lesson';
import { Card } from './components/ui';
import { componentEntrance } from './engine/preview';
import { emptyHistory, record, redo, undo, type History } from './engine/history';
import { captionBox } from './engine/caption';
import { onDiskChange } from './store/live';
import { keepSelection } from './engine/selection';
import { copyElements, pasteElements } from './engine/clipboard';

const DEFAULT_PEN_WIDTH = 4;
// How long a "changed on disk" note stays in the banner.
const DISK_NOTE_MS = 4000;
// Nudge for a paste into the scene the shapes came from, so the copy isn't hidden under them.
const PASTE_NUDGE = 20;
// Alt+arrow moves selected shapes in time by this much; with Shift, the bigger step.
const SHIFT_SMALL_MS = 1000;
const SHIFT_BIG_MS = 5000;
const PLAY_LEAD_IN_MS = 300;
const MAX_CANVAS = 4000;

export default function App({ studio }: { studio: Studio }) {
  const [projects, setProjects] = useState<Project[]>(studio.projects);
  const [currentId, setCurrentId] = useState(studio.currentId);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [recording, setRecording] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  // Shift/Cmd multi-selection, valid only for the scene it was made in.
  const [picks, setPicks] = useState<{ key: string; list: number[] }>({ key: '', list: [] });
  // Selected CC line in the timeline, valid only for its scene.
  const [cuePick, setCuePick] = useState<{ key: string; index: number } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [components, setComponents] = useState<DrawingComponent[]>(studio.components);
  const [save, setSave] = useState<{ state: SaveState; error?: string }>({ state: SaveState.Saved });
  const [saver] = useState(() => startSaving(studio, (state, error) => setSave({ state, error })));
  const [draft, setDraft] = useState<Project | null>(null);
  const [generationBusy, setGenerationBusy] = useState(false);
  const [tool, setTool] = useState<Tool>(studio.fresh ? Tool.Lesson : Tool.Select);
  const [saveError, setSaveError] = useState('');
  const [badgeMode, setBadgeMode] = useState<BadgeMode>(BadgeMode.Order);
  const [penColor, setPenColor] = useState('ink');
  const [penWidth, setPenWidth] = useState(DEFAULT_PEN_WIDTH);
  const [fillColor, setFillColor] = useState('red');
  const [fillPattern, setFillPattern] = useState<Pattern>({ fillStyle: FillStyle.Hachure, hachureAngle: DEFAULT_ANGLE, hachureGap: DEFAULT_GAP });
  const [fillError, setFillError] = useState('');
  const [lastStroke, setLastStroke] = useState<{ key: string; index: number } | null>(null);
  const returnScene = useRef(0);
  const returnTool = useRef<Tool>(Tool.Select);
  const stage = useRef<Stage | null>(null);
  const soundInput = useRef<HTMLSelectElement | null>(null);
  const [mediaOwner,setMediaOwner]=useState<'narration'|'music'|'sounds'|null>(null);
  const mediaBusy=mediaOwner!==null;
  const busy = generationBusy || mediaBusy;

  const project = draft ?? projects.find((p) => p.id === currentId) ?? projects[0];
  const drawing = draft ? draftDrawing(draft) : undefined;

  // Timeline frame on the stage (scrub or after play); null once the scene is redrawn for editing.
  const [frameShown, setFrameShown] = useState<{ project: Project; time: number } | null>(null);
  const onPreview=useCallback((index:number|null,active:boolean,frame?:{project:Project;time:number})=>{
    if(index!==null){setSceneIndex(index);}setPreviewing(active);
    if(frame){setFrameShown(frame);}
  },[]);
  // Redraw a scene fully drawn for editing (drops any timeline frame).
  function showStatic(index: number) {
    setFrameShown(null);
    stage.current?.show(index, false);
  }
  const playback=usePlayback(project,stage,onPreview);
  const componentPlay = useComponentPlay(stage);

  // Voice library (studio-data/voice.json), saved shortly after each change.
  const [voices, setVoicesState] = useState<VoiceLibrary>(() => parseVoiceLibrary(null));
  const [voiceError, setVoiceError] = useState('');
  const voiceTimer = useRef(0);
  useEffect(() => { void loadVoices().then(setVoicesState).catch((e: Error) => setVoiceError(e.message)); }, []);
  function setVoices(next: VoiceLibrary) {
    setVoicesState(next);
    window.clearTimeout(voiceTimer.current);
    voiceTimer.current = window.setTimeout(() => { void saveVoices(next).then(() => setVoiceError('')).catch((e: Error) => setVoiceError(e.message)); }, 400);
  }
  // The whole component as one placed copy, for the Motion card's looping preview.
  const draftCopy = useMemo(() => draft && placeComponent({ id: draft.id, name: draft.name, size: draft.size,
    elements: draft.scenes[0].elements as DrawingComponent['elements'] }, [0, 0]), [draft]);

  const mode: Mode = recording ? Mode.Record : draft ? Mode.Component : previewing || playback.active ? Mode.Play : Mode.Edit;
  const penOn = tool === Tool.Pen && (mode === Mode.Edit || mode === Mode.Component);
  const fillOn = tool === Tool.Fill && (mode === Mode.Edit || mode === Mode.Component);

  // Every change is written to studio-data/ on disk.
  useEffect(() => saver.projects(projects), [saver, projects]);
  useEffect(() => saver.components(components), [saver, components]);
  useEffect(() => saver.current(currentId), [saver, currentId]);

  // Live sync: take in files an agent (or editor) changed on disk, without saving them back.
  const [diskNote, setDiskNote] = useState('');
  // A short note in the stage banner, e.g. after copying.
  const flashTimer = useRef(0);
  const flash = (text: string) => {
    setDiskNote(text);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setDiskNote(''), DISK_NOTE_MS);
  };
  const openId = useRef(currentId);
  useEffect(() => { openId.current = currentId; }, [currentId]);
  // Open scene, read by the live-sync handler to keep the selection.
  const openScene = useRef(sceneIndex);
  useEffect(() => { openScene.current = sceneIndex; }, [sceneIndex]);
  useEffect(() => {
    let timer = 0;
    const note = (text: string) => { setDiskNote(text); window.clearTimeout(timer); timer = window.setTimeout(() => setDiskNote(''), DISK_NOTE_MS); };
    const stop = onDiskChange((u) => {
      if (u.error) { note(`⚠ ${u.error}`); return; }
      if (u.collection === 'projects') {
        if (u.item === null) {
          saver.forgetProject(u.id);
          setProjects((list) => {
            if (list.length < 2) { return list; }
            const rest = list.filter((p) => p.id !== u.id);
            // The open project is gone: open another, and remember that one.
            if (u.id === openId.current) { setCurrentId(rest[0].id); setSceneIndex(0); setSelected(null); }
            return rest;
          });
          note('A project file was deleted on disk');
          return;
        }
        const p = u.item!;
        saver.acceptProject(p);
        setProjects((list) => list.some((x) => x.id === p.id) ? list.map((x) => x.id === p.id ? p : x) : [...list, p]);
        if (p.id === openId.current) {
          // Keep the picked shape (and the side panel's scroll) when it still exists.
          const scene = Math.min(openScene.current, p.scenes.length - 1);
          setSceneIndex(scene);
          setSelected((s) => keepSelection(s, p, scene));
        }
        note(`↻ Updated from disk: ${p.name}`);
        return;
      }
      if (u.item === null) {
        saver.forgetComponent(u.id);
        setComponents((list) => list.filter((c) => c.id !== u.id));
        return;
      }
      // Library only: copies already placed in scenes keep their own drawing.
      const c = u.item!;
      saver.acceptComponent(c);
      setComponents((list) => list.some((x) => x.id === c.id) ? list.map((x) => x.id === c.id ? c : x) : [...list, c]);
      note(`↻ Updated from disk: ${c.name}`);
    });
    return () => { stop(); window.clearTimeout(timer); };
  }, [saver]);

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
    // Only project changes redraw; scene navigation is handled in goScene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  // Undo history per project, and one for the component being edited.
  const histories = useRef(new Map<string, History<Project>>());
  const [, setHistoryTick] = useState(0);
  const historyKey = draft ? `component:${draft.id}` : project.id;
  const history = histories.current.get(historyKey) ?? emptyHistory<Project>();

  function updateProject(next: Project) {
    histories.current.set(historyKey, record(history, project, performance.now()));
    setHistoryTick((n) => n + 1);
    playback.stop();
    if (componentPlay.playing) { componentPlay.stop(); }
    setPreviewing(false);
    if (draft) { setDraft(next); return; }
    setProjects((list) => list.map((p) => (p.id === next.id ? next : p)));
    setSceneIndex((i) => Math.min(i, next.scenes.length - 1));
  }

  function updateScene(scene: Scene) {
    updateProject({ ...project, scenes: project.scenes.map((s, i) => i === sceneIndex ? scene : s) });
  }

  // Copied shapes, kept while switching scenes and projects. from: the scene they came from.
  const [cameraKey, setCameraKey] = useState<{ key: string; index: number } | null>(null);
  const [clipboard, setClipboard] = useState<{ items: SceneElement[]; from: string } | null>(null);

  function copySelection() {
    if (selected === null) { return; }
    const indexes = picked.length > 1 ? picked : [selected];
    setClipboard({ items: copyElements(project.scenes[sceneIndex], indexes), from: sceneKey });
    flash(`Copied ${indexes.length} shape${indexes.length === 1 ? '' : 's'} · paste with ⌘V in any scene or project`);
  }

  function pasteClipboard() {
    if (!clipboard) { return; }
    const offset = clipboard.from === sceneKey ? PASTE_NUDGE : 0;
    const { scene: next, indexes } = pasteElements(project.scenes[sceneIndex], clipboard.items, { offset, intoComponent: !!draft });
    updateScene(next);
    setTool(Tool.Select);
    setPicks({ key: sceneKey, list: indexes.length > 1 ? indexes : [] });
    setSelected(indexes[indexes.length - 1] ?? null);
  }

  // copy: the placed copy being edited (saves to it only), or null for the library item.
  const [editCopy, setEditCopy] = useState<{ projectId: string; scene: number; index: number } | null>(null);

  // cues: the scene's CC lines shifted to the copy's start, shown as a timing guide only.
  function openComponent(c: DrawingComponent, cues: Cue[] = [], copy: typeof editCopy = null) {
    setEditCopy(copy);
    if (!draft) { returnScene.current = sceneIndex; returnTool.current = tool; }
    playback.stop();
    setPreviewing(false); setSelected(null); setSceneIndex(0); setTool(Tool.Select);
    setSaveError('');
    setDraft(componentDraft(c, cues));
  }

  // Step back or forward through the open project's (or component's) edits.
  function stepHistory(back: boolean) {
    const result = back ? undo(history, project) : redo(history, project);
    if (!result) { return; }
    histories.current.set(historyKey, result.history);
    setHistoryTick((n) => n + 1);
    playback.stop();
    setPreviewing(false);
    setSelected(null);
    setPicks({ key: '', list: [] });
    if (draft) { setDraft(result.value); return; }
    setProjects((list) => list.map((p) => (p.id === result.value.id ? result.value : p)));
    setSceneIndex((i) => Math.min(i, result.value.scenes.length - 1));
  }

  function closeComponent() {
    if (draft) { histories.current.delete(`component:${draft.id}`); }
    if (componentPlay.playing) { componentPlay.stop(); }
    playback.stop(); setPreviewing(false); setSelected(null);
    setDraft(null); setEditCopy(null); setSceneIndex(returnScene.current); setTool(returnTool.current);
  }

  function saveComponent() {
    if (!drawing) { return; }
    try {
      const c = parseComponent(drawing);
      // A placed copy: save to that copy only, the library stays as it is.
      if (editCopy) {
        setProjects((list) => list.map((p) => p.id === editCopy.projectId ? saveCopy(p, editCopy.scene, editCopy.index, c) : p));
        closeComponent();
        return;
      }
      const next = components.some((item) => item.id === c.id)
        ? components.map((item) => item.id === c.id ? c : item) : [...components, c];
      // Saved to the library only; copies already placed in scenes stay as they are.
      setComponents(next);
      closeComponent();
    } catch (e) { setSaveError((e as Error).message); }
  }

  function addComponent(c: DrawingComponent, point: Point = [80, 180]) {
    const scene = project.scenes[sceneIndex];
    const instance = placeComponent(c, point);
    updateScene(appendTimed(scene, instance));
    setSelected(scene.elements.length);
    setTool(Tool.Select);
  }

  // Component editor: copy a library component's parts in as one picked group.
  function insertIntoDraft(c: DrawingComponent, point: Point | null = null) {
    if (!draft) { return; }
    const { elements, indexes } = insertParts(draft.scenes[0].elements as ShapeElement[], c, point, draft.size);
    updateProject({ ...draft, scenes: [{ ...draft.scenes[0], elements }] });
    setTool(Tool.Select);
    setPicks({ key: sceneKey, list: indexes });
    setSelected(indexes[indexes.length - 1]);
  }

  // Switch scene without playing; show it fully drawn for editing.
  function goScene(i: number) {
    const clamped = Math.min(project.scenes.length - 1, Math.max(0, i));
    playback.stop();
    setPreviewing(false);
    setSelected(null);
    setSceneIndex(clamped);
    showStatic(clamped);
  }

  // Play the current scene only, from the playhead when it sits inside it.
  function playScene(from?: number) {
    const entry = playback.timeline.scenes[sceneIndex];
    playback.play(from ?? playStart(entry, playback.time), entry.offset + entry.duration);
  }

  // Play from the current scene (or the playhead inside it) to the end of the video.
  function playToEnd() {
    setSelected(null);
    playback.play(playStart(playback.timeline.scenes[sceneIndex], playback.time));
  }

  // Component editor: play the whole component on its canvas, or stop.
  function toggleComponentPlay() {
    if (componentPlay.playing) { componentPlay.stop(); return; }
    if (!drawing) { return; }
    setSelected(null);
    componentPlay.play(drawing);
  }

  function replay() { playScene(playback.timeline.scenes[sceneIndex].offset); }

  function playAll() {
    setSelected(null);playback.play(0);
  }

  // Leave preview and show the scene fully drawn again.
  function backToEdit() {
    playback.stop();
    setPreviewing(false);
    showStatic(sceneIndex);
  }

  function startRecord() {
    setSelected(null);
    setRecording(true);
    playback.play(0);
  }

  function stopRecord() {
    setRecording(false);
    backToEdit();
  }

  function selectElement(index: number | null, additive = false, exact = false) {
    playback.stop();
    setPreviewing(false);
    showStatic(sceneIndex);
    if (index !== null) { setTool(Tool.Select); }

    // Shift/Cmd click toggles a shape in the multi-selection.
    if (additive && index !== null) {
      const current = new Set(picked.length ? picked : selected !== null ? [selected] : []);
      if (current.has(index)) { current.delete(index); } else { current.add(index); }
      const list = [...current];
      setPicks({ key: sceneKey, list });
      setSelected(list.length ? list[list.length - 1] : null);
      return;
    }
    setCuePick(null);
    // A grouped part picks its whole group, unless Alt asked for just this part.
    const members = index === null || exact ? [] : groupMembers(sceneElements, index);
    setPicks({ key: sceneKey, list: members.length > 1 ? members : [] });
    setSelected(index);
  }

  // Drag-select: pick everything in the box; Shift adds to the current pick.
  function pickArea(indexes: number[], additive: boolean) {
    const base = additive ? (picked.length ? picked : selected !== null ? [selected] : []) : [];
    const list = [...new Set([...base, ...indexes])];
    if (list.length <= 1) { selectElement(list[0] ?? null); return; }
    playback.stop();
    setPreviewing(false);
    showStatic(sceneIndex);
    setTool(Tool.Select);
    setPicks({ key: sceneKey, list });
    setSelected(list[list.length - 1]);
  }

  // Replace picked shapes with one new component, saved to the library.
  function groupPicked(indexes: number[], name: string) {
    const scene = project.scenes[sceneIndex];
    const { elements, component } = groupComponent(scene, indexes, name, crypto.randomUUID());
    updateScene({ ...scene, elements });
    setComponents((list) => [...list, component]);
    setPicks({ key: sceneKey, list: [] });
    setSelected(Math.min(...indexes));
    return component;
  }

  function deletePicked() {
    const scene = project.scenes[sceneIndex];
    updateScene({ ...scene, elements: scene.elements.filter((_, j) => !picked.includes(j)) });
    setPicks({ key: sceneKey, list: [] });
    setSelected(null);
  }

  function updateElement(index: number, element: SceneElement) {
    const scene = project.scenes[sceneIndex];
    updateScene({ ...scene, elements: scene.elements.map((el, j) => j === index ? element : el) });
  }

  function moveMany(changes: [number, SceneElement][]) {
    const scene = project.scenes[sceneIndex];
    const next = new Map(changes);
    updateScene({ ...scene, elements: scene.elements.map((el, j) => next.get(j) ?? el) });
  }

  function deleteElement() {
    const scene = project.scenes[sceneIndex];
    updateScene({ ...scene, elements: scene.elements.filter((_, j) => j !== selected) });
    setSelected(null);
  }

  function duplicateElement() {
    if (selected === null) { return; }
    const scene = project.scenes[sceneIndex];
    const original = scene.elements[selected];
    // A component copy becomes its own library component, a variation to edit freely.
    const variant = original.type === 'group' && !draft ? componentVariant(original, components, crypto.randomUUID()) : null;
    if (variant) { setComponents((list) => [...list, variant.component]); }
    const copy = moveElement(variant ? variant.copy : original, 20, 20);
    updateScene({ ...scene, elements: [...scene.elements, copy] });
    setSelected(scene.elements.length);
  }

  function retimeElement(index: number, startMs: number) {
    const scene = project.scenes[sceneIndex];
    updateScene({ ...scene, elements: retime(scene, index, startMs) });
  }

  function addScene() {
    updateProject(addBlankScene(project));
    setSceneIndex(project.scenes.length);
    setSelected(null);
  }

  // Delete the open scene; undo brings it back.
  function deleteScene() {
    const name = scene.title || `Scene ${sceneIndex + 1}`;
    if (!window.confirm(`Delete scene ${sceneIndex + 1} "${name}"? Undo brings it back.`)) { return; }
    updateProject(removeScene(project, sceneIndex));
    setSceneIndex(Math.max(0, sceneIndex - 1));
    setSelected(null);
  }

  // Open the AI panel at its new-scene card.
  function openSceneWriter() {
    pickTool(Tool.Lesson);
    requestAnimationFrame(() => document.getElementById(SCENE_WRITER_ID)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }

  function addStroke(points: Point[]) {
    const el = strokeToPath(points, { color: penColor, width: penWidth });
    if (!el) { return; }

    const scene = project.scenes[sceneIndex];
    const index = scene.elements.length;
    updateScene(appendTimed(scene, el));
    setLastStroke({ key: sceneKey, index });
  }

  // Paint bucket: fill the closed area around the click with its own shape.
  function addFill(point: Point) {
    const scene = project.scenes[sceneIndex];
    const area = regionAt(sceneParts(scene.elements), point, project.size);
    if (!area) { setFillError("That area isn't closed. Click inside a shape whose outline meets up."); return; }
    setFillError('');
    const index = scene.elements.length;
    updateScene(appendTimed(scene, { type: 'polygon', points: area, stroke: 'none', fill: fillColor, ...fillPattern }));
    setLastStroke({ key: sceneKey, index });
  }

  function undoStroke() {
    if (!canUndoStroke || !lastStroke) { return; }
    const scene = project.scenes[sceneIndex];
    updateScene({ ...scene, elements: scene.elements.filter((_, j) => j !== lastStroke.index) });
    setLastStroke(null);
    setSelected(null);
  }

  function addElement(type: ElementType | 'figure') {
    const scene = project.scenes[sceneIndex];
    updateScene(appendTimed(scene, structuredClone(type === 'figure' ? FIGURE_TEMPLATE : TEMPLATES[type])));
    setTool(Tool.Select);
    selectElement(scene.elements.length);
  }

  function createProject(p = newProject(`Project ${projects.length + 1}`)) {
    playback.stop();
    setPreviewing(false);
    setSelected(null);
    setProjects(list => [...list, p]);
    setTool(Tool.Select);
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

  // Clicking the caption on the page shows its style card in the scene panel.
  function openCaptionStyle() {
    selectElement(null);
    setTool(Tool.Select);
    window.setTimeout(() => document.getElementById('caption-style')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  function pickTool(next: Tool) {
    setTool(next);
    if (next !== Tool.Select) { setSelected(null); }
  }

  // Space play/pause · ←/→ scene · R replay · V select · P pen · Esc back out.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName;
      if (['TEXTAREA', 'INPUT', 'SELECT'].includes(tag)) { return; }
      if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) { return; }
      if (busy) { return; }

      // Cmd/Ctrl+Z undo, Shift+Cmd/Ctrl+Z or Ctrl+Y redo.
      const mod = e.metaKey || e.ctrlKey;
      if (mod && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y')) {
        if (mode !== Mode.Edit && mode !== Mode.Component) { return; }
        e.preventDefault();
        stepHistory(e.key.toLowerCase() === 'z' && !e.shiftKey);
        return;
      }

      // Alt+←/→ moves the selected shapes 1 s earlier/later; with Shift, 5 s.
      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && selected !== null && (mode === Mode.Edit || mode === Mode.Component)) {
        e.preventDefault();
        const step = (e.shiftKey ? SHIFT_BIG_MS : SHIFT_SMALL_MS) * (e.key === 'ArrowLeft' ? -1 : 1);
        updateScene({ ...scene, elements: shiftTiming(scene, picked.length > 1 ? picked : [selected], step) });
        return;
      }

      // Cmd/Ctrl+C copies the selected shapes; Cmd/Ctrl+V pastes them into this scene.
      if (mod && (e.key.toLowerCase() === 'c' || e.key.toLowerCase() === 'v') && (mode === Mode.Edit || mode === Mode.Component)) {
        if (window.getSelection()?.toString()) { return; }
        if (e.key.toLowerCase() === 'c' && selected !== null) { e.preventDefault(); copySelection(); }
        if (e.key.toLowerCase() === 'v' && clipboard) { e.preventDefault(); pasteClipboard(); }
        return;
      }

      // Delete or Backspace removes the selected shape, or all picked ones.
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected !== null && (mode === Mode.Edit || mode === Mode.Component)) {
        e.preventDefault();
        if (picked.length > 1) { deletePicked(); } else { deleteElement(); }
        return;
      }

      if (e.key === "Escape") {
        if (recording) { stopRecord(); return; }
        if (mode === Mode.Play) { backToEdit(); return; }
        if (tool === Tool.Pen || tool === Tool.Fill) { setTool(Tool.Select); }
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        if (playback.active) { playback.stop(); return; }
        if (recording) { playback.play(); return; }
        if (draft) { toggleComponentPlay(); return; }
        playScene();
        return;
      }
      if (draft) {
        if (e.key === 'v') { setTool(Tool.Select); }
        if (e.key === 'p') { setTool(Tool.Pen); }
        if (e.key === 'f') { setTool(Tool.Fill); }
        return;
      }
      if (e.key === "ArrowRight") { goScene(sceneIndex + 1); return; }
      if (e.key === "ArrowLeft") { goScene(sceneIndex - 1); return; }
      if (e.key.toLowerCase() === "r") { replay(); return; }
      if (mode !== Mode.Edit) { return; }
      if (e.key === 'v') { pickTool(Tool.Select); }
      if (e.key === 'p') { pickTool(Tool.Pen); }
      if (e.key === 'f') { pickTool(Tool.Fill); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const ratio = `${project.size[0]} / ${project.size[1]}`;
  const sceneKey = `${draft ? 'component' : 'project'}:${project.id}:${sceneIndex}`;
  const scene = project.scenes[sceneIndex];
  const sceneElements = scene.elements;
  const canUndoStroke = lastStroke?.key === sceneKey && lastStroke.index === sceneElements.length - 1;
  const marks = elementOrder(scene);
  const animations = elementAnimations(scene);
  const element = selected === null ? undefined : sceneElements[selected];
  // Camera view being aimed: only in this scene, with no shape selected.
  const activeCamera = !draft && selected === null && cameraKey?.key === sceneKey && scene.camera?.[cameraKey.index] ? cameraKey.index : null;
  const selectedCue = !draft && cuePick?.key === sceneKey && scene.subtitles?.[cuePick.index] ? cuePick.index : null;
  const picked = picks.key === sceneKey && selected !== null ? picks.list.filter((i) => i < sceneElements.length) : [];
  // Components can't hold stick figures, so a pick with one can't become a component.
  const pickedFigure = picked.some((i) => sceneElements[i].type === 'figure');
  const sceneTitle = scene.title || `Scene ${sceneIndex + 1}`;
  // Clickable caption area: the scene caption, or the first CC line when CC replaces it.
  const captionText = project.cc !== false && scene.subtitles?.length ? scene.subtitles[0].text : scene.caption;
  const captionHit = captionText ? captionBox(captionText, project.size, project.captionStyle) : undefined;

  const banner = diskNote ? { text: diskNote, loud: true }
    : mode === Mode.Play ? { text: '▶ Preview · click the page or press Esc to edit', loud: true }
    : mode === Mode.Component ? { text: editCopy ? `❖ Editing this copy of ${draft?.name} · the library stays as it is` : `❖ Editing ${draft?.name} in the library · placed copies don't change`, loud: true }
    : penOn ? { text: '✎ Pen on · drag on the page to draw · Esc to stop', loud: true }
    : { text: element ? 'Drag to move · drag its bar below to change when it appears' : 'Click a shape to select it', loud: false };

  // Shape list kept under the selected shape's panel, so more can be Shift/Cmd-picked.
  const shapeList = (title: string) => <Card title={title}>
    <ShapeList scene={scene} selected={selected} picked={picked} onSelect={selectElement}
      onPickRange={(list) => pickArea(list, false)} onScene={updateScene} />
    <span className="hint">Shift-click picks a range, Cmd-click adds or removes one.</span>
  </Card>;

  // Group name every picked part shares, if any (offers Ungroup).
  const pickedGroups = new Set(picked.map((i) => groupName(sceneElements[i])));
  const sharedGroupName = pickedGroups.size === 1 ? [...pickedGroups][0] : undefined;

  const shapePanel = picked.length > 1
    ? <GroupPanel key={picked.join(',')} elements={picked.map((i) => sceneElements[i])} onDelete={deletePicked} onCopy={copySelection}
      onClear={() => selectElement(null)} onGroup={draft || pickedFigure ? undefined : (name) => groupPicked(picked, name)}
      starts={picked.map((i) => animations[i].start)}
      onTogether={(startMs) => updateScene({ ...scene, elements: appearTogether(scene, picked, startMs) })}
      onShift={(deltaMs) => updateScene({ ...scene, elements: shiftTiming(scene, picked, deltaMs) })}
      onMorph={!draft && picked.length === 2 && picked.every((i) => canMorph(sceneElements[i])) ? () => {
        // The one that appears first turns into the other.
        const [from, into] = [...picked].sort((a, b) => animations[a].start - animations[b].start || a - b);
        updateScene(morphInto(scene, from, into));
        selectElement(from > into ? from - 1 : from);
      } : undefined}
      onStyle={(patch) => updateScene({ ...scene, elements: restyle(scene.elements, picked, patch) })}
      sharedGroup={draft ? sharedGroupName : undefined}
      onSimpleGroup={draft ? () => updateScene({ ...scene, elements: groupParts(scene.elements, picked) }) : undefined}
      onUngroup={draft ? (name) => updateScene({ ...scene, elements: ungroupParts(scene.elements, name) }) : undefined}
      onAddToLibrary={pickedFigure ? undefined : (name) => {
        const { component } = groupComponent(scene, picked, name, crypto.randomUUID());
        setComponents((list) => [...list, component]);
      }} />
    : element && selected !== null && <ShapePanel key={`${sceneKey}:${selected}`} element={element} mark={marks[selected]}
    animation={animations[selected]} onChange={(next) => updateElement(selected, next)} onDelete={deleteElement} onDuplicate={duplicateElement} onCopy={copySelection}
    soundInput={soundInput} onDeselect={() => setSelected(null)}
    onEditComponent={draft || element.type !== 'group' ? undefined : () => {
      // The copy's own drawing; the library's default motion if it has one.
      const motion = components.find((item) => item.id === element.componentId)?.animation;
      openComponent({ id: element.id, name: element.name, size: element.size, elements: element.elements, ...(motion ? { animation: motion } : {}) },
        shiftCues(scene.subtitles ?? [], animations[selected].start), { projectId: project.id, scene: sceneIndex, index: selected });
    }}
    insideCount={draft ? 0 : shapesInside(sceneElements, selected).length}
    sceneMs={draft ? undefined : sceneDuration(scene)}
    onSplitMorph={draft || !element.animation?.morph ? undefined : () => updateScene(splitMorph(scene, selected))}
    onHighlight={draft ? undefined : (kind) => {
      setSelected(scene.elements.length);
      updateScene({ ...scene, elements: [...scene.elements, highlightFor(scene, selected, kind)] });
    }}
    cues={scene.subtitles}
    onMakeComponent={draft || element.type === 'figure' ? undefined : () => {
      const inside = shapesInside(sceneElements, selected);
      const text = [selected, ...inside].map((i) => sceneElements[i]).find((e) => e.type === 'text');
      openComponent(groupPicked([selected, ...inside], text?.type === 'text' ? text.text : 'Drawing'));
    }}
    onPlay={draft ? undefined : () => playScene(playback.timeline.scenes[sceneIndex].offset + Math.max(0, animations[selected].start - PLAY_LEAD_IN_MS))} />;

  return (
    <div className={`app ${mode}`}>
      <Header mode={mode === Mode.Record ? Mode.Play : mode} save={save.state} saveError={save.error} sceneLabel={`Scene ${sceneIndex + 1} · ${sceneTitle}`}
        projectMenu={<ProjectMenu projects={projects} currentId={project.id} badgeMode={badgeMode} onBadgeMode={setBadgeMode}
          onSelect={(id) => {
            playback.stop(); setPreviewing(false); setSelected(null);
            setCurrentId(id); setSceneIndex(0);
          }}
          onCreate={createProject} onRename={(name) => updateProject({ ...project, name })} onDelete={deleteProject}
          onAiLesson={() => { createProject(); pickTool(Tool.Lesson); }} />}
        componentName={draft?.name ?? ''} componentSize={project.size}
        editingCopy={!!editCopy}
        onComponentName={(name) => { if (draft) { setDraft({ ...draft, name }); } }}
        onPrev={() => goScene(sceneIndex - 1)} onNext={() => goScene(sceneIndex + 1)}
        onReplay={replay} onPlayScene={() => playScene()} onPlayAll={playAll} onPlayToEnd={playToEnd} onRecord={startRecord}
        onPause={() => playback.stop()} onBackToEdit={backToEdit}
        onDiscard={closeComponent} onSave={saveComponent}
        canUndo={!busy && history.past.length > 0} canRedo={!busy && history.future.length > 0}
        onUndo={() => stepHistory(true)} onRedo={() => stepHistory(false)}
        componentPlaying={componentPlay.playing} onPlayComponent={toggleComponentPlay} />

      <ToolRail tool={tool} inComponent={!!draft} disabled={busy} onTool={pickTool} onAddShape={addElement} />

      {/* Voice editor covers the stage and timeline; kept mounted so a running generation is not lost. */}
      {!draft && <div className="voiceArea" hidden={tool !== Tool.Voice}>
        <VoiceEditor scene={scene} sceneIndex={sceneIndex} voice={voiceFor(voices, project.voiceId)}
          titles={project.scenes.map((s, i) => s.title || `Scene ${i + 1}`)}
          onScene={updateScene} onGoScene={goScene} onBusy={(working) => { if (working) { playback.stop(); } setGenerationBusy(working); }} />
      </div>}

      <main className="stageArea" onClick={mode === Mode.Play ? backToEdit : undefined}>
        <div className="banner"><span className={banner.loud ? 'loud' : ''}>{banner.text}</span></div>
        <StageView ratio={ratio} onReady={onReady} size={project.size}
          sceneKey={sceneKey} pen={penOn ? { color: penColor, width: penWidth } : null} onStroke={addStroke} onFillAt={fillOn ? addFill : undefined}
          elements={sceneElements} selected={selected} picked={picked}
          captionHit={draft ? undefined : captionHit} onCaption={openCaptionStyle} onPickArea={pickArea} onMoveMany={moveMany}
          groupOf={(i) => groupMembers(sceneElements, i)}
          camera={activeCamera === null ? undefined : scene.camera?.[activeCamera]}
          view={!draft && frameShown?.project === project ? cameraAt(scene.camera, frameShown.time, project.size) : undefined}
          onCamera={(key) => {
            if (activeCamera === null) { return; }
            updateScene({ ...scene, camera: scene.camera?.map((k, i) => i === activeCamera ? fitCameraKey(key, project.size) : k) });
          }}
          marks={marks} badgeMode={badgeMode}
          editing={!recording && !previewing && !busy && !componentPlay.playing} onSelect={selectElement} onMove={updateElement}
          onDropComponent={(id, point) => {
            const c = components.find((item) => item.id === id);
            if (!c) { return; }
            if (draft) { insertIntoDraft(c, point); return; }
            addComponent(c, point);
          }} />
        {recording && <div className="recordHint">Space pause · Esc to leave record mode</div>}
      </main>

      <aside className="panel">
        {draft && !element && <div className="draftHead">
          <div className="panelSub">Component · {draft.size.map(Math.round).join(' × ')} · {sceneElements.length} parts</div>
          <h2 className="panelTitle">{draft.name}</h2>
          <span className="hint">Redraw it with AI, paste a drawing, or edit parts by hand. Save puts it back in every scene that uses it.</span>
        </div>}
        <fieldset className="panelBody" disabled={busy} hidden={!(tool === Tool.Select || (draft && tool !== Tool.Pen && tool !== Tool.Library))}>
          {draft ? <>
            {element ? <>{shapePanel}{shapeList('Parts')}</> : <>
              <MotionCard animation={draft.componentAnimation ?? componentEntrance(drawing!)} custom={!!draft.componentAnimation}
                element={draftCopy ?? undefined}
                hint="How every placed copy comes in, unless a copy sets its own."
                playLabel={componentPlay.playing ? '❚❚ Stop' : '▶ Play on canvas'} onPlay={toggleComponentPlay}
                onChange={(componentAnimation) => setDraft({ ...draft, componentAnimation })} />
              <Card title="Parts">
                <ShapeList scene={scene} selected={selected} picked={picked} onSelect={selectElement}
                  onPickRange={(list) => pickArea(list, false)} onScene={updateScene} />
                <span className="hint">Click a part to edit it. Shift-click picks a range, Cmd-click adds one. Drag rows to change the drawing order.</span>
              </Card>
            </>}
            <div className="error" role="status">{saveError}</div>
          </> : selectedCue !== null && scene.subtitles ? <CuePanel key={`${sceneKey}:${selectedCue}`} cue={scene.subtitles[selectedCue]} index={selectedCue}
              count={scene.subtitles.length} sceneMs={sceneDuration(scene)} onClose={() => setCuePick(null)}
              onStep={(i) => setCuePick({ key: sceneKey, index: i })}
              onChange={(cue) => updateScene({ ...scene, subtitles: scene.subtitles!.map((c, i) => i === selectedCue ? cue : c) })}
              onDelete={() => { updateScene({ ...scene, subtitles: scene.subtitles!.filter((_, i) => i !== selectedCue) }); setCuePick(null); }} />
            : element || picked.length > 1 ? <>{shapePanel}{shapeList('In this scene')}</>
            : <ScenePanel scene={scene} index={sceneIndex} count={project.scenes.length} ccOn={project.cc !== false}
              captionStyle={project.captionStyle ?? {}} onCaptionStyle={(captionStyle) => updateProject({ ...project, captionStyle })}
              onScene={updateScene} onSelect={selectElement} onSound={() => pickTool(Tool.Sound)}
              onDelete={project.scenes.length > 1 ? deleteScene : undefined}
              pasteCount={clipboard?.items.length ?? 0} onPaste={pasteClipboard}
              size={project.size} cameraKey={activeCamera} onCameraKey={(i) => setCameraKey(i === null ? null : { key: sceneKey, index: i })}
              advanced={<JsonEditor key={`project:${project.id}`} project={project} onChange={(next) => { setSelected(null); updateProject(next); }} />} />}
        </fieldset>

        {/* Component editor: AI for just the selected parts. Outside the busy fieldset so Cancel works. */}
        {draft && element && selected !== null && <fieldset disabled={mediaBusy} className="panelBody partsFirst">
          <RefineParts key={(picked.length ? picked : [selected]).join(',')} count={picked.length || 1}
            parts={partsOf(sceneElements as ShapeElement[], picked.length ? picked : [selected], draft.name)}
            onBusy={(working) => { if (working) { componentPlay.stop(); } setGenerationBusy(working); }}
            onResult={(drawing) => {
              const elements = replaceParts(draft.scenes[0].elements as ShapeElement[], picked.length ? picked : [selected], drawing);
              setSelected(null);
              setDraft({ ...draft, scenes: [{ ...draft.scenes[0], elements }] });
            }} />
        </fieldset>}

        {draft && tool === Tool.Library && <div className="panelBody">
          <LibraryPicker components={components.filter((c) => c.id !== draft.id)} onAdd={(c) => insertIntoDraft(c)} />
        </div>}

        {!draft && tool === Tool.Voice && <div className="panelBody">
          <VoiceSetupPanel library={voices} activeId={voiceFor(voices, project.voiceId).id} onLibrary={setVoices}
            onPick={(voiceId) => updateProject({ ...project, voiceId })} />
          <div className="error" role="status">{voiceError}</div>
        </div>}

        {fillOn && <FillPanel color={fillColor} pattern={fillPattern} error={fillError} canUndo={canUndoStroke}
          onColor={setFillColor} onPattern={(patch) => setFillPattern({ ...fillPattern, ...patch })} onUndo={undoStroke} onDone={() => setTool(Tool.Select)} />}

        {penOn && <PenPanel color={penColor} width={penWidth} canUndo={canUndoStroke}
          onColor={setPenColor} onWidth={setPenWidth} onUndo={undoStroke} onDone={() => setTool(Tool.Select)} />}

        {/* Stateful panels stay mounted: unmounting cancels uploads and generation. */}
        <fieldset disabled={mediaBusy} className="panelBody"
          hidden={draft ? !!element || tool === Tool.Library : tool !== Tool.Library}>
          <ComponentLibrary components={components} draft={drawing} onBusy={(working) => {
            if (working) { playback.stop(); setPreviewing(false); showStatic(sceneIndex); }
            setGenerationBusy(working);
          }}
            onNew={() => { openComponent({ id: crypto.randomUUID(), name: 'New component', size: [400, 400], elements: [] }); }}
            onOpen={openComponent} onPlace={addComponent} onGenerate={(c) => { openComponent(c); }} />
        </fieldset>

        {draft && !element && <div className="panelBody">
          <PasteSvg name={draft.name} size={draft.size} onUse={(size, elements) => {
            setSelected(null);
            setDraft({ ...draft, size, scenes: [{ ...draft.scenes[0], elements }] });
          }} />
          <Card title="Canvas">
            <div className="grid2">
              {(['W', 'H'] as const).map((label, axis) => <label key={label} className="inline"><span>{label}</span>
                <input type="number" aria-label={`Canvas ${label}`} min="1" max={MAX_CANVAS} value={draft.size[axis]} onChange={(e) => {
                  const n = e.target.valueAsNumber;
                  if (!Number.isFinite(n) || n < 1 || n > MAX_CANVAS) { return; }
                  const size: [number, number] = axis === 0 ? [n, draft.size[1]] : [draft.size[0], n];
                  setDraft({ ...draft, size });
                }} /></label>)}
            </div>
          </Card>
        </div>}

        {!draft && <div className="panelBody" hidden={tool !== Tool.Sound}>
          <div><h2 className="panelTitle">Sound</h2><div className="panelSub">Scene {sceneIndex + 1} · {sceneTitle}</div></div>
          <fieldset className="panelBody" disabled={busy}><SoundEffectsPanel value={project.soundEffects}
            onChange={soundEffects => updateProject({ ...project, soundEffects })} /></fieldset>
          <fieldset className="panelBody" disabled={generationBusy || (mediaOwner !== null && mediaOwner !== 'narration')}><NarrationPanel key={`${project.id}:${sceneIndex}`} scene={scene}
            onBusy={working=>{if(working){playback.stop();}setMediaOwner(owner=>working?'narration':owner==='narration'?null:owner);}}
            onChange={updateScene}/></fieldset>
          <fieldset className="panelBody" disabled={generationBusy || (mediaOwner !== null && mediaOwner !== 'sounds')}>
            <SceneSoundsPanel key={`${project.id}:${sceneIndex}`} sounds={scene.sounds} sceneMs={sceneDuration(scene)}
              onBusy={working => { if (working) { playback.stop(); } setMediaOwner(owner => working ? 'sounds' : owner === 'sounds' ? null : owner); }}
              onChange={sounds => updateScene({ ...scene, sounds })} />
          </fieldset>
          <SubtitlesPanel scene={scene} cc={project.cc !== false} onScene={updateScene} onCc={(cc) => updateProject({ ...project, cc })} />
          <fieldset className="panelBody" disabled={generationBusy || (mediaOwner !== null && mediaOwner !== 'music')}><BackgroundMusicPanel key={project.id} music={project.music}
            onBusy={working=>{if(working){playback.stop();}setMediaOwner(owner=>working?'music':owner==='music'?null:owner);}}
            onChange={music=>updateProject({...project,music})}/></fieldset>
        </div>}

        {!draft && <fieldset className="panelBody" disabled={mediaBusy} hidden={tool !== Tool.Lesson}>
          <fieldset disabled={generationBusy} className="panelBody">
            <ChatDraft components={components} onCreate={createProject} />
          </fieldset>
          <LessonWizard project={project} components={components} onBusy={(working) => {
            if (working) { playback.stop(); setPreviewing(false); }
            setGenerationBusy(working);
          }} onProject={updateProject} />
          <SceneWriter project={project} components={components} sceneIndex={sceneIndex} onProject={updateProject}
            onGoScene={(i) => { setSceneIndex(i); setSelected(null); }} onBusy={(working) => {
              if (working) { playback.stop(); setPreviewing(false); }
              setGenerationBusy(working);
            }} />
        </fieldset>}

        {!draft && <fieldset className="panelBody" disabled={busy} hidden={tool !== Tool.Export}>
          <ExportPanel key={project.id} project={project} duration={playback.timeline.duration}/>
        </fieldset>}

        <div className="error" role="status">{playback.error}</div>
      </aside>

      <Timeline scenes={playback.timeline.scenes} sceneIndex={sceneIndex} time={playback.time}
        soundEffects={draft ? undefined : project.soundEffects} onSoundSelect={(i) => {
          selectElement(i, false, true);
          requestAnimationFrame(() => soundInput.current?.focus());
        }}
        playing={mode === Mode.Play} audioFocus={tool === Tool.Sound} selected={selected} music={draft ? undefined : project.music}
        onSelect={selectElement} onScrub={(t) => { setSelected(null); playback.seek(t); }}
        onRetime={retimeElement} onScene={goScene} onAddScene={draft ? undefined : addScene} onAiScene={draft ? undefined : openSceneWriter} onAudio={() => { if (!draft) { pickTool(Tool.Sound); } }} narration={!draft}
        onCues={(subtitles) => updateScene({ ...scene, subtitles })}
        onFit={draft ? undefined : () => updateScene(fitScene(scene))}
        selectedCue={selectedCue} onCueSelect={draft ? undefined : (index) => {
          selectElement(null); setTool(Tool.Select); setCuePick({ key: sceneKey, index });
        }} />
    </div>
  );
}

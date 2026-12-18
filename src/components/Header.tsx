import type { ReactNode } from 'react';
import { Mode } from './tool';
import { SaveState } from '../store/studio';
import { Button } from './ui';
import { Variant } from './variant';

interface Props {
  mode: Mode;
  save: SaveState;
  saveError?: string;
  projectMenu: ReactNode;
  sceneLabel: string;
  componentName: string;
  componentSize: [number, number];
  // Editing one placed copy, not the library item.
  editingCopy: boolean;
  onComponentName: (name: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onReplay: () => void;
  onPlayScene: () => void;
  onPlayAll: () => void;
  onPlayToEnd: () => void;
  onRecord: () => void;
  onPause: () => void;
  onBackToEdit: () => void;
  onDiscard: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  componentPlaying: boolean;
  onPlayComponent: () => void;
  onSave: () => void;
}

// Top bar. Content depends on mode: editing, previewing, or component editor.
export function Header(p: Props) {
  return <header className="header">
    <div className="brand">Sketch Studio</div>

    {p.mode === Mode.Edit && <>
      {p.projectMenu}
      <div className={`saved ${p.save}`} title={p.saveError ?? 'Saved to studio-data/ on this computer'}>
        {p.save === SaveState.Saving ? 'Saving…' : p.save === SaveState.Failed ? '⚠ Not saved' : '✓ Saved'}</div>
      <div className="transport">
        <button type="button" className="roundBtn" title="Undo (⌘Z)" disabled={!p.canUndo} onClick={p.onUndo}>↶</button>
        <button type="button" className="roundBtn" title="Redo (⇧⌘Z)" disabled={!p.canRedo} onClick={p.onRedo}>↷</button>
      </div>
      <div className="spacer" />
      <div className="transport">
        <button type="button" className="roundBtn" title="Previous scene (←)" onClick={p.onPrev}>◀</button>
        <button type="button" className="roundBtn" title="Replay scene (R)" onClick={p.onReplay}>↻</button>
        <button type="button" className="roundBtn" title="Play from here (Space)" onClick={p.onPlayScene}>▶</button>
        <button type="button" className="roundBtn" title="Next scene (→)" onClick={p.onNext}>▶▶</button>
      </div>
      <Button variant={Variant.Primary} onClick={p.onPlayAll}>▶ Play all</Button>
      <Button onClick={p.onPlayToEnd} title="Play from this scene to the end of the video">▶ To the end</Button>
      <Button onClick={p.onRecord}><span className="recDot" />Record mode</Button>
    </>}

    {p.mode === Mode.Play && <>
      <div className="chip">▶ Previewing</div>
      <div className="headTitle">{p.sceneLabel}</div>
      <div className="spacer" />
      <button type="button" className="roundBtn filled" title="Pause (Space)" onClick={p.onPause}>❚❚</button>
      <Button onClick={p.onBackToEdit}>Back to editing · Esc</Button>
    </>}

    {p.mode === Mode.Component && <>
      <div className="chip">❖ Component editor</div>
      <input className="nameInput" aria-label="Component name" value={p.componentName} onChange={(e) => p.onComponentName(e.target.value)} />
      <div className="transport">
        <button type="button" className="roundBtn" title="Undo (⌘Z)" disabled={!p.canUndo} onClick={p.onUndo}>↶</button>
        <button type="button" className="roundBtn" title="Redo (⇧⌘Z)" disabled={!p.canRedo} onClick={p.onRedo}>↷</button>
      </div>
      <div className="headNote">Canvas {Math.round(p.componentSize[0])} × {Math.round(p.componentSize[1])}</div>
      <button type="button" className={`roundBtn ${p.componentPlaying ? 'filled' : ''}`} title="Play the component (Space)"
        onClick={p.onPlayComponent}>{p.componentPlaying ? '❚❚' : '▶'}</button>
      <div className="spacer" />
      <div className="headNote">{p.editingCopy ? 'One copy · the library stays as it is'
        : 'Library item · placed copies keep their own drawing'}</div>
      <Button variant={Variant.Text} onClick={p.onDiscard}>Discard draft</Button>
      <Button variant={Variant.Success} onClick={p.onSave}>{p.editingCopy ? '✓ Save this copy & return' : '✓ Save component & return'}</Button>
    </>}
  </header>;
}

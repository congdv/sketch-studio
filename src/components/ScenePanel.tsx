import type { ReactNode } from 'react';
import type { CaptionStyle, Scene } from '../engine/types';
import { CaptionStyleCard } from './CaptionStyleCard';
import { CameraCard } from './CameraCard';
import { fitScene, sceneDuration } from '../engine/timeline';
import { ShapeList } from './ShapeList';
import { Card, Stepper } from './ui';
import { MicIcon } from './icons';

const MS_PER_SECOND = 1000;
const LENGTH_STEP_MS = 1000;
const MIN_LENGTH_MS = 1000;
const MAX_LENGTH_MS = 180000;

interface Props {
  scene: Scene;
  index: number;
  count: number;
  ccOn: boolean;
  captionStyle: CaptionStyle;
  onCaptionStyle: (style: CaptionStyle) => void;
  advanced: ReactNode;
  onScene: (scene: Scene) => void;
  onSelect: (index: number, additive?: boolean) => void;
  onSound: () => void;
  // Missing when this is the only scene.
  onDelete?: () => void;
  // Shapes waiting on the clipboard; pastes them into this scene.
  pasteCount?: number;
  onPaste?: () => void;
  size: [number, number];
  // Camera view being aimed on the stage.
  cameraKey: number | null;
  onCameraKey: (index: number | null) => void;
}

// Nothing selected: scene title, caption, length, shape list.
export function ScenePanel({ scene, index, count, ccOn, captionStyle, onCaptionStyle, advanced, onScene, onSelect, onSound, onDelete, pasteCount = 0, onPaste, size, cameraKey, onCameraKey }: Props) {
  const length = sceneDuration(scene);

  // Automatic length becomes a fixed one only when the user changes it.
  function setLength(delta: number) {
    const rounded = Math.round(length / LENGTH_STEP_MS) * LENGTH_STEP_MS;
    onScene({ ...scene, duration: Math.max(MIN_LENGTH_MS, Math.min(MAX_LENGTH_MS, rounded + delta)) });
  }

  const audio = scene.audio ? `${(scene.audio.duration / MS_PER_SECOND).toFixed(1)}s attached` : 'none yet';

  return <>
    <div>
      <div className="panelSub">Scene {index + 1} of {count}</div>
      <h2 className="panelTitle">{scene.title || `Scene ${index + 1}`}</h2>
    </div>

    <Card>
      <label className="field"><span className="hint">Scene title</span>
        <input className="input" value={scene.title ?? ''} onChange={(e) => onScene({ ...scene, title: e.target.value })} /></label>
      <label className="field"><span className="hint">Caption{scene.subtitles?.length && ccOn ? ' · hidden: this scene shows its CC lines instead' : ''}</span>
        <textarea className="textarea caption" rows={2} value={scene.caption}
          onChange={(e) => onScene({ ...scene, caption: e.target.value })} /></label>
      <div className="grid2">
        <Stepper label={scene.duration === undefined ? 'Length · auto' : 'Length'} value={`${(length / MS_PER_SECOND).toFixed(1)}s`}
          onDec={() => setLength(-LENGTH_STEP_MS)} onInc={() => setLength(LENGTH_STEP_MS)} />
        <label className="check"><input type="checkbox" checked={scene.inherit ?? false}
          onChange={(e) => onScene({ ...scene, inherit: e.target.checked })} />Keep last scene's drawing</label>
      </div>
      <button type="button" className="btn btn-text" title="Ends 0.5s after the last shape, CC line or voice clip"
        onClick={() => onScene(fitScene(scene))}>⇤ Fit length to content</button>
    </Card>

    <CaptionStyleCard style={captionStyle} onChange={onCaptionStyle} />

    <Card title="In this scene">
      <ShapeList scene={scene} selected={null} onSelect={onSelect} onScene={onScene} />
      {pasteCount > 0 && onPaste && <button type="button" className="btn btn-ghost" onClick={onPaste}>
        Paste {pasteCount} copied shape{pasteCount === 1 ? '' : 's'} (⌘V)</button>}
      <span className="hint">Click a shape on the page or a bar in the timeline to edit it. Drag rows to change the order.</span>
    </Card>

    <CameraCard scene={scene} size={size} active={cameraKey} onActive={onCameraKey} onScene={onScene} />

    <button type="button" className="linkCard" onClick={onSound}>
      <span><MicIcon /> Narration · {audio}</span><span className="arrow">→</span>
    </button>

    {onDelete && <button type="button" className="btn btn-ghost btn-danger" onClick={onDelete}>Delete scene {index + 1}</button>}

    <details><summary>Advanced · project JSON</summary>{advanced}</details>
  </>;
}

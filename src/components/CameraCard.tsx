import type { CameraKey, Scene } from '../engine/types';
import { addCameraKey, fitCameraKey, MAX_ZOOM, MIN_ZOOM } from '../engine/camera';
import { sceneDuration } from '../engine/timeline';
import { Card, Stepper } from './ui';

const MS_PER_SECOND = 1000;
const TIME_STEP_MS = 100;
const ZOOM_STEP = 0.25;

interface Props {
  scene: Scene;
  size: [number, number];
  // View being edited: its frame shows on the stage, drag it to pan.
  active: number | null;
  onActive: (index: number | null) => void;
  onScene: (scene: Scene) => void;
}

// Zoom into a detail or pan across the page over the scene's time.
export function CameraCard({ scene, size, active, onActive, onScene }: Props) {
  const keys = scene.camera ?? [];
  const length = sceneDuration(scene);
  const save = (next: CameraKey[]) => onScene({ ...scene, camera: next.length ? next : undefined });
  const patch = (i: number, change: Partial<CameraKey>) =>
    save(keys.map((k, j) => j === i ? fitCameraKey({ ...k, ...change }, size) : k));

  function add() {
    const next = addCameraKey(scene.camera, length, size);
    save(next);
    onActive(next.length - 1);
  }

  function remove(i: number) {
    save(keys.filter((_, j) => j !== i));
    onActive(null);
  }

  return <Card title="Camera">
    {keys.map((k, i) => <div key={i} className={i === active ? 'cameraKey on' : 'cameraKey'}>
      <button type="button" className="btn btn-text" title="Show this view's frame on the page"
        onClick={() => onActive(i === active ? null : i)}>{i === active ? '◉' : '○'} View {i + 1}</button>
      <div className="grid2">
        <Stepper label="At" value={`${(k.at / MS_PER_SECOND).toFixed(1)}s`}
          onDec={() => patch(i, { at: Math.max(0, k.at - TIME_STEP_MS) })} onInc={() => patch(i, { at: Math.min(length, k.at + TIME_STEP_MS) })} />
        <Stepper label="Zoom" value={`${k.zoom.toFixed(2)}×`}
          onDec={() => patch(i, { zoom: Math.max(MIN_ZOOM, k.zoom - ZOOM_STEP) })} onInc={() => patch(i, { zoom: Math.min(MAX_ZOOM, k.zoom + ZOOM_STEP) })} />
      </div>
      <button type="button" className="btn btn-text btn-danger" onClick={() => remove(i)}>Remove view</button>
    </div>)}
    <button type="button" className="btn btn-ghost" onClick={add}>＋ {keys.length ? 'Add a view' : 'Zoom in'}</button>
    <span className="hint">{keys.length
      ? 'The camera glides from view to view. Pick a view, then drag its frame on the page to aim it.'
      : 'Zoom into a detail or pan across the page while the scene plays. The caption stays put.'}</span>
  </Card>;
}

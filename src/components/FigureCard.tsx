import type { FigureAction, FigureEl, FigurePose } from '../engine/types';
import { FIGURE_POSES } from '../engine/figure';
import { Card, Segmented, Stepper } from './ui';

const MS_PER_SECOND = 1000;
const TIME_STEP_MS = 100;
const MIN_ACTION_MS = 200;
const MAX_TIME_MS = 180000;
const NEW_ACTION_MS = 2000;
const NEW_ACTION_GAP_MS = 300;
const FACINGS: { value: 'right' | 'left'; label: string }[] = [{ value: 'right', label: 'Faces right →' }, { value: 'left', label: '← Faces left' }];

interface Props {
  figure: FigureEl;
  // Scene time the figure finishes drawing, so the first action follows it.
  shownAt: number;
  sceneMs?: number;
  onChange: (figure: FigureEl) => void;
}

const seconds = (ms: number) => `${(ms / MS_PER_SECOND).toFixed(1)}s`;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

// Stick figure: which way it faces and what it does over the scene.
export function FigureCard({ figure: f, shownAt, sceneMs, onChange }: Props) {
  const setActions = (actions: FigureAction[]) => onChange({ ...f, actions });
  const patch = (i: number, change: Partial<FigureAction>) => setActions(f.actions.map((a, j) => j === i ? { ...a, ...change } : a));

  // A new action follows the last one (or the drawing), kept inside the scene.
  function add() {
    const after = Math.max(shownAt, ...f.actions.map((a) => a.start + a.duration + NEW_ACTION_GAP_MS));
    const latest = sceneMs === undefined ? after : Math.max(0, sceneMs - MIN_ACTION_MS);
    const start = Math.min(after, latest);
    const duration = sceneMs === undefined ? NEW_ACTION_MS : clamp(sceneMs - start, MIN_ACTION_MS, NEW_ACTION_MS);
    setActions([...f.actions, { pose: 'wave', start, duration }]);
  }

  return <Card title="Acting">
    <Segmented label="Facing" value={f.facing ?? 'right'} options={FACINGS} onChange={(facing) => onChange({ ...f, facing })} />
    {f.actions.map((a, i) => <div key={i} className="cameraKey">
      <select className="select" aria-label={`Action ${i + 1} pose`} value={a.pose}
        onChange={(e) => patch(i, { pose: e.target.value as FigurePose })}>
        {FIGURE_POSES.map((p) => <option key={p} value={p}>{p}</option>)}
      </select>
      <div className="grid2">
        <Stepper label="At" value={seconds(a.start)}
          onDec={() => patch(i, { start: clamp(a.start - TIME_STEP_MS, 0, MAX_TIME_MS) })} onInc={() => patch(i, { start: clamp(a.start + TIME_STEP_MS, 0, MAX_TIME_MS) })} />
        <Stepper label="Takes" value={seconds(a.duration)}
          onDec={() => patch(i, { duration: clamp(a.duration - TIME_STEP_MS, MIN_ACTION_MS, MAX_TIME_MS) })} onInc={() => patch(i, { duration: clamp(a.duration + TIME_STEP_MS, MIN_ACTION_MS, MAX_TIME_MS) })} />
      </div>
      <button type="button" className="btn btn-text btn-danger" onClick={() => setActions(f.actions.filter((_, j) => j !== i))}>Remove</button>
    </div>)}
    <button type="button" className="btn btn-ghost" onClick={add}>＋ Add an action</button>
    <span className="hint">Between actions it stands still. To walk across, add a walk action and "Move it later" under Motion at the same time.</span>
  </Card>;
}

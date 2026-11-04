import type { Cue, ElementAnimation, SceneElement } from '../engine/types';
import { AnimationPreview } from './AnimationPreview';
import { Card, Segmented, Stepper } from './ui';

const MS_PER_SECOND = 1000;
const TIME_STEP_MS = 100;
const MIN_DURATION_MS = 100;
const MAX_TIME_MS = 180000;
const PERIOD_STEP_MS = 200;
const SWAY_STEP_DEG = 1;
const PULSE_STEP_PCT = 2;
const MAX_AMOUNT = 360;

const ENTRANCES: ElementAnimation['entrance'][] = ['draw', 'fade', 'grow', 'slide', 'none'];
const MOTIONS: ElementAnimation['motion'][] = ['none', 'sway', 'pulse', 'spin'];
const EXITS: NonNullable<ElementAnimation['exit']>[] = ['none', 'fade', 'shrink', 'slide'];
// A new exit starts this long after the entrance ends, and takes this long.
const EXIT_GAP_MS = 2000;
const EXIT_DEFAULT_MS = 600;

interface Props {
  // Effective animation (own or automatic), so values match the timeline.
  animation: ElementAnimation;
  custom: boolean;
  element?: SceneElement;
  hint?: string;
  onChange: (animation: ElementAnimation | undefined) => void;
  onPlay?: () => void;
  playLabel?: string;
  // Scene length, so a new exit fits inside the scene.
  sceneMs?: number;
  // CC lines of the scene, to start this shape exactly when a line is spoken.
  cues?: Cue[];
}

const seconds = (ms: number) => `${(ms / MS_PER_SECOND).toFixed(1)}s`;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n * 1000) / 1000));

// How a shape comes in and what it does while it stays.
export function MotionCard({ animation: a, custom, element, hint, onChange, onPlay, playLabel = '▶ Play in scene', sceneMs, cues = [] }: Props) {
  const set = (patch: Partial<ElementAnimation>) => onChange({ ...a, ...patch });
  const nudge = (key: 'start' | 'duration' | 'period' | 'amount', delta: number, min: number, max: number) =>
    () => set({ [key]: clamp(a[key] + delta, min, max) });

  // New exits come a little after the entrance, but finish by the scene's end.
  function defaultExitStart() {
    const wanted = a.start + a.duration + EXIT_GAP_MS;
    const latest = sceneMs === undefined ? wanted : sceneMs - EXIT_DEFAULT_MS;
    return Math.max(a.start + a.duration, Math.min(wanted, latest));
  }

  // Sway turns by degrees, pulse grows by percent, spin only has a period.
  const amountStep = a.motion === 'pulse' ? PULSE_STEP_PCT : SWAY_STEP_DEG;
  const amountLabel = a.motion === 'pulse' ? `${Math.round(a.amount)}%` : `${Math.round(a.amount)}°`;

  return <Card title="Motion" action={onPlay && <button type="button" className="btn btn-text" onClick={onPlay}>{playLabel}</button>}>
    {element && <AnimationPreview element={element} animation={a} />}
    <span className="hint">How it comes in</span>
    <Segmented label="Entrance" value={a.entrance} onChange={(entrance) => set({ entrance })}
      options={ENTRANCES.map((v) => ({ value: v, label: v }))} />
    <div className="grid2">
      <Stepper label="Starts at" value={seconds(a.start)}
        onDec={nudge('start', -TIME_STEP_MS, 0, MAX_TIME_MS)} onInc={nudge('start', TIME_STEP_MS, 0, MAX_TIME_MS)} />
      <Stepper label="Takes" value={seconds(a.duration)}
        onDec={nudge('duration', -TIME_STEP_MS, MIN_DURATION_MS, MAX_TIME_MS)} onInc={nudge('duration', TIME_STEP_MS, MIN_DURATION_MS, MAX_TIME_MS)} />
    </div>
    {cues.length > 0 && <select className="select" aria-label="Start with CC line" value=""
      onChange={(e) => { if (e.target.value) { set({ start: Number(e.target.value) }); } }}>
      <option value="">⇥ Start with CC line…</option>
      {cues.map((c, i) => <option key={i} value={c.start}>{seconds(c.start)} · {c.text}</option>)}
    </select>}
    <span className="hint">While it stays</span>
    <Segmented label="Loop motion" value={a.motion} onChange={(motion) => set({ motion })}
      options={MOTIONS.map((v) => ({ value: v, label: v }))} />
    {a.motion !== 'none' && <div className="grid2">
      {a.motion !== 'spin' && <Stepper label="Amount" value={amountLabel}
        onDec={nudge('amount', -amountStep, 0, MAX_AMOUNT)} onInc={nudge('amount', amountStep, 0, MAX_AMOUNT)} />}
      <Stepper label="Every" value={seconds(a.period)}
        onDec={nudge('period', -PERIOD_STEP_MS, MIN_DURATION_MS, MAX_TIME_MS)} onInc={nudge('period', PERIOD_STEP_MS, MIN_DURATION_MS, MAX_TIME_MS)} />
    </div>}
    <span className="hint">How it leaves</span>
    <Segmented label="Exit" value={a.exit ?? 'none'} options={EXITS.map((v) => ({ value: v, label: v }))}
      onChange={(exit) => set(exit === 'none' ? { exit: undefined, exitStart: undefined, exitDuration: undefined }
        : { exit, exitStart: a.exitStart ?? defaultExitStart(), exitDuration: a.exitDuration ?? EXIT_DEFAULT_MS })} />
    {a.exit && a.exit !== 'none' && <div className="grid2">
      <Stepper label="Leaves at" value={seconds(a.exitStart ?? 0)}
        onDec={() => set({ exitStart: clamp((a.exitStart ?? 0) - TIME_STEP_MS, 0, MAX_TIME_MS) })}
        onInc={() => set({ exitStart: clamp((a.exitStart ?? 0) + TIME_STEP_MS, 0, MAX_TIME_MS) })} />
      <Stepper label="Takes" value={seconds(a.exitDuration ?? EXIT_DEFAULT_MS)}
        onDec={() => set({ exitDuration: clamp((a.exitDuration ?? EXIT_DEFAULT_MS) - TIME_STEP_MS, MIN_DURATION_MS, MAX_TIME_MS) })}
        onInc={() => set({ exitDuration: clamp((a.exitDuration ?? EXIT_DEFAULT_MS) + TIME_STEP_MS, MIN_DURATION_MS, MAX_TIME_MS) })} />
    </div>}
    {custom
      ? <button type="button" className="btn btn-text" onClick={() => onChange(undefined)}>Use automatic draw order</button>
      : <span className="hint">Automatic: follows list order. Any change makes it custom.</span>}
    {hint && <span className="hint">{hint}</span>}
  </Card>;
}

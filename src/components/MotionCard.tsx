import type { Cue, ElementAnimation, EmphasisKind, SceneElement, ShapeSound, SoundChoice } from '../engine/types';
import { SOUND_KINDS, SOUND_LIBRARY } from '../engine/sounds';
import { EMPHASES, ENTRANCES, EXITS, MOTIONS } from '../engine/animation';
import { AnimationPreview } from './AnimationPreview';
import type { Ref } from 'react';
import { Card, Segmented, Stepper } from './ui';

const MS_PER_SECOND = 1000;
const TIME_STEP_MS = 100;
const MIN_DURATION_MS = 100;
const MAX_TIME_MS = 180000;
const PERIOD_STEP_MS = 200;
const SWAY_STEP_DEG = 1;
const PULSE_STEP_PCT = 2;
const MAX_AMOUNT = 360;

// A new exit starts this long after the entrance ends, and takes this long.
const EXIT_GAP_MS = 2000;
const EXIT_DEFAULT_MS = 600;
// A new emphasis starts this long after the entrance ends, and takes this long.
const EMPHASIS_GAP_MS = 1000;
const EMPHASIS_DEFAULT_MS = 700;
// A new move glides this far right, starting a little after the entrance.
const MOVE_DEFAULT_PX = 120;
const MOVE_DEFAULT_MS = 1000;
const MOVE_GAP_MS = 500;
const NO_EMPHASIS = 'none';
const EMPHASIS_OPTIONS: (EmphasisKind | typeof NO_EMPHASIS)[] = [NO_EMPHASIS, ...EMPHASES];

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
  sound?: ShapeSound;
  onSound?: (sound: ShapeSound) => void;
  soundInput?: Ref<HTMLSelectElement>;
}

const seconds = (ms: number) => `${(ms / MS_PER_SECOND).toFixed(1)}s`;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n * 1000) / 1000));

// How a shape comes in and what it does while it stays.
export function MotionCard({ animation: a, custom, element, hint, onChange, onPlay, playLabel = '▶ Play in scene', sceneMs, cues = [], sound, onSound, soundInput }: Props) {
  const set = (patch: Partial<ElementAnimation>) => onChange({ ...a, ...patch });
  const nudge = (key: 'start' | 'duration' | 'period' | 'amount', delta: number, min: number, max: number) =>
    () => set({ [key]: clamp(a[key] + delta, min, max) });

  // New exits come a little after the entrance, but finish by the scene's end.
  function defaultExitStart() {
    const wanted = a.start + a.duration + EXIT_GAP_MS;
    const latest = sceneMs === undefined ? wanted : sceneMs - EXIT_DEFAULT_MS;
    return Math.max(a.start + a.duration, Math.min(wanted, latest));
  }

  function defaultEmphasisStart() {
    const wanted = a.start + a.duration + EMPHASIS_GAP_MS;
    const latest = sceneMs === undefined ? wanted : sceneMs - EMPHASIS_DEFAULT_MS;
    return Math.max(a.start + a.duration, Math.min(wanted, latest));
  }
  const emphasis = a.emphasis;
  const moveEmphasis = (key: 'start' | 'duration', delta: number, min: number) => () => {
    if (!emphasis) { return; }
    set({ emphasis: { ...emphasis, [key]: clamp(emphasis[key] + delta, min, MAX_TIME_MS) } });
  };

  const glide = a.move;
  const moveGlide = (key: 'start' | 'duration', delta: number, min: number) => () => {
    if (!glide) { return; }
    set({ move: { ...glide, [key]: clamp(glide[key] + delta, min, MAX_TIME_MS) } });
  };
  function addMove() {
    const wanted = a.start + a.duration + MOVE_GAP_MS;
    const latest = sceneMs === undefined ? wanted : sceneMs - MOVE_DEFAULT_MS;
    set({ move: { by: [MOVE_DEFAULT_PX, 0], start: Math.max(a.start + a.duration, Math.min(wanted, latest)), duration: MOVE_DEFAULT_MS } });
  }

  // Sway turns by degrees, pulse grows by percent, spin only has a period.
  const amountStep = a.motion === 'pulse' ? PULSE_STEP_PCT : SWAY_STEP_DEG;
  const amountLabel = a.motion === 'pulse' ? `${Math.round(a.amount)}%` : `${Math.round(a.amount)}°`;

  return <Card title="Motion" action={onPlay && <button type="button" className="btn btn-text" onClick={onPlay}>{playLabel}</button>}>
    {element && <AnimationPreview element={element} animation={a} />}
    {onSound && <>
      <label className="inline"><span>Sound effect</span><select ref={soundInput} className="select" aria-label="Shape sound effect" value={sound?.choice ?? 'auto'}
        onChange={e => onSound({ choice: e.target.value as SoundChoice, volume: sound?.volume ?? 1 })}>
        <option value="auto">Auto · follows motion</option><option value="off">Off</option>
        {SOUND_KINDS.map(kind => <option key={kind} value={kind}>{SOUND_LIBRARY[kind].label}</option>)}
      </select></label>
      <label className="range"><span>Shape sound volume</span><input aria-label="Shape sound volume" type="range" min="0" max="1" step="0.01"
        disabled={sound?.choice === 'off'} value={sound?.volume ?? 1} onChange={e => onSound({ choice: sound?.choice ?? 'auto', volume: Number(e.target.value) })} />
        <span>{Math.round((sound?.volume ?? 1) * 100)}</span></label>
      <span className="hint">Enable motion sound effects in Sound to hear these. Looping motions stay silent.</span>
    </>}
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
    <span className="hint">Move somewhere</span>
    {glide ? <>
      <div className="grid2">
        <Stepper label="At" value={seconds(glide.start)}
          onDec={moveGlide('start', -TIME_STEP_MS, 0)} onInc={moveGlide('start', TIME_STEP_MS, 0)} />
        <Stepper label="Takes" value={seconds(glide.duration)}
          onDec={moveGlide('duration', -TIME_STEP_MS, MIN_DURATION_MS)} onInc={moveGlide('duration', TIME_STEP_MS, MIN_DURATION_MS)} />
      </div>
      <span className="hint">Drag the round handle on the stage to set where it goes ({glide.by[0]}, {glide.by[1]} px).</span>
      <button type="button" className="btn btn-text" onClick={() => set({ move: undefined })}>Stop moving</button>
    </> : <button type="button" className="btn btn-ghost" onClick={addMove}>➝ Move it later</button>}
    {a.morph && (() => {
      const m = a.morph;
      const shift = (key: 'start' | 'duration', delta: number, min: number) => () =>
        set({ morph: { ...m, [key]: clamp(m[key] + delta, min, MAX_TIME_MS) } });
      return <>
        <span className="hint">Morphs into {/^[aeiou]/.test(m.to.type) ? 'an' : 'a'} {m.to.type}</span>
        <div className="grid2">
          <Stepper label="At" value={seconds(m.start)} onDec={shift('start', -TIME_STEP_MS, 0)} onInc={shift('start', TIME_STEP_MS, 0)} />
          <Stepper label="Takes" value={seconds(m.duration)} onDec={shift('duration', -TIME_STEP_MS, MIN_DURATION_MS)} onInc={shift('duration', TIME_STEP_MS, MIN_DURATION_MS)} />
        </div>
      </>;
    })()}
    <span className="hint">Grab attention once</span>
    <Segmented label="Emphasis" value={emphasis?.kind ?? NO_EMPHASIS}
      options={EMPHASIS_OPTIONS.map((v) => ({ value: v, label: v }))}
      onChange={(kind) => set({ emphasis: kind === NO_EMPHASIS ? undefined
        : { kind, start: emphasis?.start ?? defaultEmphasisStart(), duration: emphasis?.duration ?? EMPHASIS_DEFAULT_MS } })} />
    {emphasis && <div className="grid2">
      <Stepper label="At" value={seconds(emphasis.start)}
        onDec={moveEmphasis('start', -TIME_STEP_MS, 0)} onInc={moveEmphasis('start', TIME_STEP_MS, 0)} />
      <Stepper label="Takes" value={seconds(emphasis.duration)}
        onDec={moveEmphasis('duration', -TIME_STEP_MS, MIN_DURATION_MS)} onInc={moveEmphasis('duration', TIME_STEP_MS, MIN_DURATION_MS)} />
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

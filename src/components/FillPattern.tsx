import type { FillStyle } from '../engine/types';
import { DEFAULT_ANGLE, DEFAULT_GAP, FILL_STYLES, MAX_GAP, MIN_GAP } from '../engine/hatch';
import { Stepper } from './ui';

const ANGLE_STEP = 15;
const GAP_STEP = 1;
const FULL_TURN = 180;

export interface Pattern { fillStyle?: FillStyle; hachureAngle?: number; hachureGap?: number }

// Fill pattern picker: sketch style, then hatch angle and gap for patterns that have lines.
export function FillPattern({ value, onChange }: { value: Pattern; onChange: (patch: Pattern) => void }) {
  const style = value.fillStyle ?? 'solid';
  const angle = value.hachureAngle ?? DEFAULT_ANGLE;
  const gap = value.hachureGap ?? DEFAULT_GAP;
  // Keep the angle in -180..180 so it reads naturally.
  const turn = (a: number) => ((a + FULL_TURN) % (FULL_TURN * 2) + FULL_TURN * 2) % (FULL_TURN * 2) - FULL_TURN;

  return <>
    <label className="field"><span className="fieldLabel">Fill style</span>
      <select className="select" aria-label="Fill style" value={style} onChange={(e) => onChange({ fillStyle: e.target.value as FillStyle })}>
        {FILL_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label} · {s.hint}</option>)}
      </select></label>
    {style !== 'solid' && <>
      <Stepper label="Hatch angle" value={`${angle}°`}
        onDec={() => onChange({ hachureAngle: turn(angle - ANGLE_STEP) })} onInc={() => onChange({ hachureAngle: turn(angle + ANGLE_STEP) })} />
      <Stepper label="Hatch gap" value={`${gap}px`}
        onDec={() => onChange({ hachureGap: Math.max(MIN_GAP, gap - GAP_STEP) })} onInc={() => onChange({ hachureGap: Math.min(MAX_GAP, gap + GAP_STEP) })} />
    </>}
  </>;
}

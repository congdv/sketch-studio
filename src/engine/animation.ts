import type { ElementAnimation, EmphasisKind, SceneElement, TimeWindow } from './types.ts';

export const ENTRANCES: ElementAnimation['entrance'][] = ['draw', 'fade', 'grow', 'pop', 'slide', 'none'];
export const MOTIONS: ElementAnimation['motion'][] = ['none', 'sway', 'pulse', 'spin'];
export const EMPHASES: EmphasisKind[] = ['shake', 'wiggle', 'jump', 'zoom'];
export const EXITS: NonNullable<ElementAnimation['exit']>[] = ['none', 'fade', 'shrink', 'slide', 'erase'];

export function parseAnimation(value: unknown): ElementAnimation | undefined {
  if(value===undefined){return undefined;}
  const a=value as ElementAnimation;
  if(!a||!ENTRANCES.includes(a.entrance)||!MOTIONS.includes(a.motion)){
    throw new Error('Unsupported animation');
  }
  for(const key of ['start','duration','amount','period'] as const){
    if(!Number.isFinite(a[key])){throw new Error('Animation values must be finite numbers');}
  }
  if(a.start<0||a.start>180000||a.duration<1||a.duration>180000||a.period<100||a.period>180000||a.amount<0||a.amount>360){
    throw new Error('Animation timing or motion is out of range');
  }
  if(a.exit!==undefined){
    if(!EXITS.includes(a.exit)){throw new Error('Unsupported exit');}
    if(!Number.isFinite(a.exitStart)||!Number.isFinite(a.exitDuration)||a.exitStart!<0||a.exitStart!>180000||a.exitDuration!<1||a.exitDuration!>180000){
      throw new Error('Exit timing is out of range');
    }
  }
  if(a.emphasis!==undefined){
    if(!EMPHASES.includes(a.emphasis.kind)){throw new Error('Unsupported emphasis');}
    checkWindow(a.emphasis,'Emphasis');
  }
  if(a.move!==undefined){
    const by=a.move.by;
    if(!Array.isArray(by)||by.length!==2||!by.every((n)=>Number.isFinite(n)&&Math.abs(n)<=MAX_MOVE_PX)){throw new Error('Move offset is out of range');}
    checkWindow(a.move,'Move');
  }
  if(a.morph!==undefined){checkWindow(a.morph,'Morph');}
  return {...a};
}

const MAX_MOVE_PX = 5000;
const MAX_MS = 180000;

function checkWindow(w: TimeWindow, name: string) {
  if(!Number.isFinite(w.start)||!Number.isFinite(w.duration)||w.start<0||w.start>MAX_MS||w.duration<1||w.duration>MAX_MS){
    throw new Error(`${name} timing is out of range`);
  }
}

// Same animation, every time in it moved by deltaMs (start, exit, emphasis, move, morph).
export function offsetAnimation(a: ElementAnimation, deltaMs: number): ElementAnimation {
  return {
    ...a, start: a.start + deltaMs,
    ...(a.exitStart === undefined ? {} : { exitStart: a.exitStart + deltaMs }),
    ...(a.emphasis ? { emphasis: { ...a.emphasis, start: a.emphasis.start + deltaMs } } : {}),
    ...(a.move ? { move: { ...a.move, start: a.move.start + deltaMs } } : {}),
    ...(a.morph ? { morph: { ...a.morph, start: a.morph.start + deltaMs } } : {}),
  };
}

// Element with `a` (its effective animation) and any figure actions moved by deltaMs.
export function offsetElement(e: SceneElement, a: ElementAnimation, deltaMs: number): SceneElement {
  const moved = { ...e, animation: offsetAnimation(a, deltaMs) } as SceneElement;
  if (moved.type !== 'figure') { return moved; }
  return { ...moved, actions: moved.actions.map((x) => ({ ...x, start: x.start + deltaMs })) };
}

// Scene time when the element is done: its animation and any figure actions.
export function elementEnd(e: SceneElement, a: ElementAnimation): number {
  const acts = e.type === 'figure' ? e.actions.map((x) => x.start + x.duration) : [];
  return Math.max(animationEnd(a), ...acts);
}

// Scene time when everything in the animation has finished (motion loops aside).
export function animationEnd(a: ElementAnimation): number {
  const ends = [a.start + a.duration];
  if (a.exit && a.exit !== 'none' && a.exitStart !== undefined) { ends.push(a.exitStart + (a.exitDuration ?? 0)); }
  if (a.emphasis) { ends.push(a.emphasis.start + a.emphasis.duration); }
  if (a.move) { ends.push(a.move.start + a.move.duration); }
  if (a.morph) { ends.push(a.morph.start + a.morph.duration); }
  return Math.max(...ends);
}

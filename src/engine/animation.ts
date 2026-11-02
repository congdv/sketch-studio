import type { ElementAnimation } from './types.ts';

export function parseAnimation(value: unknown): ElementAnimation | undefined {
  if(value===undefined){return undefined;}
  const a=value as ElementAnimation;
  if(!a||!['draw','fade','grow','slide','none'].includes(a.entrance)||!['none','sway','pulse','spin'].includes(a.motion)){
    throw new Error('Unsupported animation');
  }
  for(const key of ['start','duration','amount','period'] as const){
    if(!Number.isFinite(a[key])){throw new Error('Animation values must be finite numbers');}
  }
  if(a.start<0||a.start>180000||a.duration<1||a.duration>180000||a.period<100||a.period>180000||a.amount<0||a.amount>360){
    throw new Error('Animation timing or motion is out of range');
  }
  return {...a};
}

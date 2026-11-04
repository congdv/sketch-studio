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
  if(a.exit!==undefined){
    if(!['none','fade','shrink','slide'].includes(a.exit)){throw new Error('Unsupported exit');}
    if(!Number.isFinite(a.exitStart)||!Number.isFinite(a.exitDuration)||a.exitStart!<0||a.exitStart!>180000||a.exitDuration!<1||a.exitDuration!>180000){
      throw new Error('Exit timing is out of range');
    }
  }
  return {...a};
}

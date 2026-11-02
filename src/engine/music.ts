import type { BackgroundMusic } from './types.ts';

const clamp=(n:number)=>Math.max(0,Math.min(1,n));

export function musicAt(track:BackgroundMusic,time:number,total:number){
  const end=track.loop?total:Math.min(total,track.duration);
  const fadeIn=track.fadeIn?clamp(time/Math.min(track.fadeIn,end)):1;
  const fadeOut=track.fadeOut?clamp((end-time)/Math.min(track.fadeOut,end)):1;
  return {position:track.loop?time%track.duration:Math.min(time,track.duration),
    volume:time<0||time>=end?0:track.volume*fadeIn*fadeOut};
}

import { useEffect,useMemo,useRef,useState,type RefObject } from 'react';
import { compileTimeline } from '../engine/timeline';
import type { Project } from '../engine/types';
import type { Stage } from '../engine/stage';
import { musicAt } from '../engine/music';
import { soundEvents } from '../engine/sounds';
import { createSoundPlayer } from '../store/soundPlayback';

// onPreview also gets the frame on the stage (project, scene time), so the editor can line up with it.
export function usePlayback(project:Project,stage:RefObject<Stage|null>,onPreview:(index:number|null,playing:boolean,frame?:{project:Project;time:number})=>void){
  const timeline=useMemo(()=>compileTimeline(project),[project]);
  const effects=useMemo(()=>soundEvents(project),[project]);
  const [sounds]=useState(()=>createSoundPlayer());
  const playToken=useRef(0);
  const [playhead,setPlayhead]=useState({project,time:0,active:false});const [error,setError]=useState('');
  const time=playhead.project===project?playhead.time:0;const active=playhead.project===project&&playhead.active;
  const setTime=(time:number)=>setPlayhead(p=>({project,time,active:p.project===project&&p.active}));
  const setActive=(active:boolean)=>setPlayhead(p=>({project,time:p.project===project?p.time:0,active}));
  const frame=useRef(0);const timeRef=useRef(0);const audio=useRef<HTMLAudioElement|null>(null);const audioId=useRef('');
  const music=useRef<HTMLAudioElement|null>(null);const musicId=useRef('');
  function stop(){playToken.current++;cancelAnimationFrame(frame.current);audio.current?.pause();music.current?.pause();sounds.stop();setActive(false);onPreview(null,false);}
  function draw(t:number,playing:boolean){
    timeRef.current=t;setTime(t);const at=timeline.locate(t);
    stage.current?.showFrame(timeline.frame(t));onPreview(at.index,playing,{project,time:at.time});
    if(!playing){audio.current?.pause();music.current?.pause();return;}
    const clip=at.scene.audio;const id=clip?.id??'';
    if(id!==audioId.current){audio.current?.pause();audioId.current=id;audio.current=id?new Audio(`/api/media/audio/${id}`):null;}
    const media=audio.current;
    if(media&&clip){
      media.volume=Math.min(1,clip.volume);
      const wanted=at.time/1000;
      if(Math.abs(media.currentTime-wanted)>.25){media.currentTime=wanted;}
      if(wanted<clip.duration/1000&&media.paused){void media.play().catch(()=>setError('Audio playback was blocked. Click Play again.'));}
    }
    const track=project.music;
    if((track?.id??'')!==musicId.current){
      music.current?.pause();musicId.current=track?.id??'';music.current=track?new Audio(`/api/media/audio/${track.id}`):null;
    }
    if(track&&music.current){
      const player=music.current;const state=musicAt(track,t,timeline.duration);player.loop=track.loop;player.volume=state.volume;
      if(Math.abs(player.currentTime-state.position/1000)>.25){player.currentTime=state.position/1000;}
      if(state.volume>0&&player.paused){void player.play().catch(()=>setError('Music playback was blocked. Click Play again.'));}
      if(state.volume===0){player.pause();}
    }
  }
  function play(start=timeRef.current,end=timeline.duration){
    stop();setError('');setActive(true);const base=start>=timeline.duration?0:start;
    const token=playToken.current;
    const begin=()=>{
      if(playToken.current!==token){return;}
      const began=performance.now();
      const tick=()=>{const t=Math.min(end,base+performance.now()-began);draw(t>=end?Math.max(base,end-.001):t,true);
        if(t>=end){timeRef.current=end;setTime(end);stop();return;}frame.current=requestAnimationFrame(tick);};tick();
    };
    if(!effects.length){begin();return;}
    const clips=effects.filter(e=>e.start<end).map(e=>({...e,duration:Math.min(e.duration,end-e.start)}));
    void sounds.play(clips,base).then(begin).catch((e:Error)=>{
      if(playToken.current!==token){return;}stop();setError(`Sound effects: ${e.message}`);
    });
  }
  function seek(t:number){stop();draw(Math.min(timeline.duration,Math.max(0,t)),false);}
  useEffect(()=>{
    const invalidate=()=>{playToken.current++;cancelAnimationFrame(frame.current);sounds.stop();audio.current?.pause();music.current?.pause();};
    invalidate();audioId.current='';audio.current=null;musicId.current='';music.current=null;timeRef.current=0;
    return invalidate;
  },[project,sounds]);
  useEffect(()=>()=>sounds.dispose(),[sounds]);
  return {timeline,time,active,error,play,stop,seek};
}

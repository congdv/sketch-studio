import { useEffect,useRef,useState } from 'react';
import type { BackgroundMusic } from '../engine/types';
import { uploadAudio } from '../store/media';

interface Props{music?:BackgroundMusic;onChange:(music:BackgroundMusic|undefined)=>void;onBusy:(busy:boolean)=>void}
const DEFAULT_VOLUME=0.15;
const DEFAULT_FADE_MS=2000;

export function BackgroundMusicPanel({music,onChange,onBusy}:Props){
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const abort=useRef<AbortController|null>(null);const alive=useRef(true);const callback=useRef(onBusy);const audio=useRef<HTMLAudioElement|null>(null);
  useEffect(()=>{callback.current=onBusy;},[onBusy]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;abort.current?.abort();callback.current(false);};},[]);
  useEffect(()=>{if(audio.current){audio.current.volume=music?.volume??DEFAULT_VOLUME;}},[music?.volume]);

  async function upload(file:File){
    const controller=new AbortController();abort.current=controller;setError('');setBusy(true);onBusy(true);
    try{
      const asset=await uploadAudio(file,file.name,'music',controller.signal);
      if(alive.current&&!controller.signal.aborted){onChange({...asset,volume:music?.volume??DEFAULT_VOLUME,loop:music?.loop??true,fadeIn:music?.fadeIn??DEFAULT_FADE_MS,fadeOut:music?.fadeOut??DEFAULT_FADE_MS});}
    }catch(e){if(alive.current){setError(controller.signal.aborted?'Cancelled. Previous music is unchanged.':(e as Error).message);}}
    finally{abort.current=null;if(alive.current){setBusy(false);onBusy(false);}}
  }

  const fade=(label:string,key:'fadeIn'|'fadeOut')=><label>{label}<input type="number" min="0" max="60" step="0.5" value={(music?.[key]??0)/1000} disabled={busy} onChange={e=>{
    const value=e.target.valueAsNumber;if(music&&Number.isFinite(value)&&value>=0&&value<=60){onChange({...music,[key]:value*1000});}
  }}/></label>;

  return <details className="musicPanel"><summary>Background music {music?'· attached':''}</summary>
    <p className="hint">One music track plays across the whole lesson, independently of your voice recordings.</p>
    <label className="fileButton">{music?'Replace background music':'Upload background music'}<input aria-label="Background music file" type="file" accept="audio/*" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0];if(file){void upload(file);}e.target.value='';
    }}/></label>
    {busy&&<><p>Processing music…</p><button onClick={()=>abort.current?.abort()}>Cancel music upload</button></>}
    {music&&<>
      <p>{music.name} · {(music.duration/1000).toFixed(1)}s</p>
      <label>Music volume · {Math.round(music.volume*100)}%<input aria-label="Music volume" type="range" min="0" max="1" step="0.01" disabled={busy} value={music.volume} onChange={e=>onChange({...music,volume:Number(e.target.value)})}/></label>
      <label className="check"><input type="checkbox" checked={music.loop} disabled={busy} onChange={e=>onChange({...music,loop:e.target.checked})}/>Loop music to the end</label>
      <div className="fields">{fade('Music fade in (s)','fadeIn')}{fade('Music fade out (s)','fadeOut')}</div>
      <label>Source preview<audio ref={audio} controls src={`/api/media/audio/${music.id}`}/></label>
      <p className="hint">Use timeline playback to hear your voice and music together with fades.</p>
      <button disabled={busy} onClick={()=>onChange(undefined)}>Remove background music</button>
    </>}
    {!music&&<p className="hint">Up to 50 MB and 10 minutes. Export stops the music at the end of the lesson.</p>}
    <div className="error" role="status">{error}</div>
  </details>;
}

import { useEffect,useRef,useState } from 'react';
import type { BackgroundMusic } from '../engine/types';
import { uploadAudio } from '../store/media';
import { Card, Stepper, Button } from './ui';
import { Variant } from './variant';

interface Props{music?:BackgroundMusic;onChange:(music:BackgroundMusic|undefined)=>void;onBusy:(busy:boolean)=>void}
const DEFAULT_VOLUME=0.15;
const DEFAULT_FADE_MS=2000;
const FADE_STEP_MS=500;
const MAX_FADE_MS=60000;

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

  const fade=(label:string,key:'fadeIn'|'fadeOut')=>{
    const value=music?.[key]??0;
    const step=(delta:number)=>()=>{if(music&&!busy){onChange({...music,[key]:Math.max(0,Math.min(MAX_FADE_MS,value+delta))});}};
    return <Stepper label={label} value={`${(value/1000).toFixed(1)}s`} onDec={step(-FADE_STEP_MS)} onInc={step(FADE_STEP_MS)}/>;
  };

  const picker=<label className="dropZone">⤒ {music?'Replace the music file':'Add a music file · up to 50 MB'}<input aria-label="Background music file" type="file" accept="audio/*" disabled={busy} onChange={e=>{
    const file=e.target.files?.[0];if(file){void upload(file);}e.target.value='';
  }}/></label>;

  return <Card title="♪ Music · whole lesson" action={music&&<button type="button" className="btn btn-text btn-danger" disabled={busy} onClick={()=>onChange(undefined)}>Remove</button>}>
    {busy&&<><p>Processing music…</p><Button variant={Variant.Text} onClick={()=>abort.current?.abort()}>Cancel</Button></>}
    {music?<>
      <div className="well">
        <div>{music.name} <span className="hint">· {(music.duration/1000).toFixed(1)}s</span></div>
        <audio ref={audio} controls src={`/api/media/audio/${music.id}`}/>
      </div>
      <label className="range"><span>Music volume · whole video</span><input aria-label="Music volume" type="range" min="0" max="1" step="0.01" disabled={busy} value={music.volume} onChange={e=>onChange({...music,volume:Number(e.target.value)})}/><span>{Math.round(music.volume*100)}</span></label>
      <div className="grid2">{fade('Fade in','fadeIn')}{fade('Fade out','fadeOut')}</div>
      <label className="check"><input type="checkbox" checked={music.loop} disabled={busy} onChange={e=>onChange({...music,loop:e.target.checked})}/>Loop if the lesson is longer</label>
      {picker}
      <p className="hint">Play the timeline to hear voice and music together with fades.</p>
    </>:<>{picker}<p className="hint">One track plays across the whole lesson. Up to 10 minutes. Export stops it at the end.</p></>}
    <div className="error" role="status">{error}</div>
  </Card>;
}

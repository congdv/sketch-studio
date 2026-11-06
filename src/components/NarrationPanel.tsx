import { useEffect,useRef,useState } from 'react';
import type { Scene,SceneAudio } from '../engine/types';
import { generateVoice,mediaRequest,uploadAudio,appendVoice } from '../store/media';
import { Button, Card, Segmented } from './ui';
import { Variant } from './variant';
import { MicIcon } from './icons';

const Source={Record:'record',Upload:'upload',Voice:'voice'} as const;
type Source=typeof Source[keyof typeof Source];
const SOURCES=[{value:Source.Record,label:'● Record'},{value:Source.Upload,label:'⤒ Upload'},{value:Source.Voice,label:'✦ AI voice'}];
const VOICES=['marin','cedar','coral','alloy','sage'];

interface Props{scene:Scene;onChange:(scene:Scene)=>void;onBusy:(busy:boolean)=>void}
export function NarrationPanel({scene,onChange,onBusy}:Props){
  const [busy,setBusy]=useState(false);const [recording,setRecording]=useState(false);const [error,setError]=useState('');
  const [source,setSource]=useState<Source>(Source.Voice);
  const [provider,setProvider]=useState('openai');const [voice,setVoice]=useState('marin');const [status,setStatus]=useState({openai:false,local:false});
  const [gap,setGap]=useState(2);
  const controller=useRef<AbortController|null>(null);const recorder=useRef<MediaRecorder|null>(null);const stream=useRef<MediaStream|null>(null);const alive=useRef(true);
  const busyCallback=useRef(onBusy);
  useEffect(()=>{busyCallback.current=onBusy;},[onBusy]);
  useEffect(()=>{alive.current=true;void mediaRequest<{openai:boolean;local:boolean}>('/status').then(setStatus).catch(()=>{});
    return ()=>{alive.current=false;controller.current?.abort();if(recorder.current?.state==='recording'){recorder.current.stop();}stream.current?.getTracks().forEach(t=>t.stop());busyCallback.current(false);};},[]);
  async function operation(task:(signal:AbortSignal)=>Promise<SceneAudio>){
    const abort=new AbortController();controller.current=abort;setBusy(true);onBusy(true);setError('');
    try{const audio=await task(abort.signal);if(alive.current&&!abort.signal.aborted){onChange({...scene,audio});}}
    catch(e){if(alive.current){setError(abort.signal.aborted?'Cancelled. Previous narration is unchanged.':(e as Error).message);}}
    finally{if(alive.current){setBusy(false);onBusy(false);}controller.current=null;}
  }
  async function record(){
    setError('');setBusy(true);onBusy(true);
    try{
      const media=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!alive.current){media.getTracks().forEach(t=>t.stop());return;}
      stream.current=media;const rec=new MediaRecorder(media);recorder.current=rec;const parts:Blob[]=[];
      rec.ondataavailable=e=>{if(e.data.size){parts.push(e.data);}};
      rec.onstop=()=>{media.getTracks().forEach(t=>t.stop());if(!alive.current){return;}setRecording(false);
        void operation(signal=>uploadAudio(new Blob(parts,{type:rec.mimeType}),'Recorded narration','recording',signal));};
      rec.start();setRecording(true);
    }catch(e){setError((e as Error).message);setBusy(false);onBusy(false);}
  }
  const tooLong=scene.audio&&scene.duration!==undefined&&scene.audio.duration>scene.duration;
  return <Card title={<><MicIcon /> Narration</>}>
    <textarea className="textarea" rows={3} aria-label="Script" placeholder="Write what you'll say in this scene" value={scene.narration??''} disabled={busy} onChange={e=>onChange({...scene,narration:e.target.value})}/>
    <Segmented label="Narration source" options={SOURCES.map(o=>({...o,disabled:busy}))} value={source} onChange={setSource}/>

    {source===Source.Voice&&<>
      <div className="grid2"><label className="field"><span className="fieldLabel">Provider</span><select className="select" disabled={busy} value={provider} onChange={e=>setProvider(e.target.value)}>
        <option value="openai">OpenAI</option><option value="local" disabled={!status.local}>This computer · offline</option>
      </select></label></div>
      {provider==='openai'&&<div className="chips" role="radiogroup" aria-label="AI voice">{VOICES.map(v=><button key={v} type="button" role="radio" aria-checked={v===voice}
        className={v===voice?'on':''} disabled={busy} onClick={()=>setVoice(v)}>{v}</button>)}</div>}
      {provider==='openai'&&!status.openai&&<p className="hint">AI voice needs OPENAI_API_KEY in .env.local, then restart Studio. Recording, uploading, and local computer voice work without it.</p>}
      <Button variant={Variant.Primary} className="wide" disabled={busy||!scene.narration?.trim()||(provider==='openai'&&!status.openai)} onClick={()=>void operation(signal=>generateVoice(scene.narration??'',provider,voice,signal))}>{busy&&!recording?'Making voice-over…':'✦ Make voice-over'}</Button>
      {provider==='openai'&&<p className="hint">AI-generated voice. Review it before publishing.</p>}
    </>}
    {source===Source.Record&&<button type="button" className={`recordBtn ${recording?'on':''}`} disabled={busy&&!recording} onClick={()=>recording?recorder.current?.stop():void record()}>
      <i/>{recording?'Stop recording':'Start recording'}</button>}
    {source===Source.Upload&&<label className="dropZone">⤒ Click to choose an audio file<input type="file" accept="audio/*" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0];if(file){void operation(signal=>uploadAudio(file,file.name,'upload',signal));}e.target.value='';
    }}/></label>}
    {busy&&!recording&&<Button variant={Variant.Text} onClick={()=>controller.current?.abort()}>Cancel</Button>}

    {scene.audio&&<>
      <div className="well">
        <div>{scene.audio.name} <span className="hint">· {(scene.audio.duration/1000).toFixed(1)}s</span></div>
        <audio controls src={`/api/media/audio/${scene.audio.id}`}/>
        {tooLong?<span className="error">Longer than the scene. Fit the scene before export.</span>:<span className="ok">✓ fits the scene</span>}
      </div>
      <label className="range"><span>Voice volume · this scene</span><input type="range" aria-label="Voice volume for this scene" min="0" max="1" step="0.05" value={scene.audio.volume} disabled={busy} onChange={e=>onChange({...scene,audio:{...scene.audio!,volume:Number(e.target.value)}})}/><span>{Math.round(scene.audio.volume*100)}</span></label>
      <div className="btnRow"><button type="button" className="btn btn-ghost" disabled={busy} onClick={()=>onChange({...scene,duration:Math.ceil((scene.audio!.duration+500)/100)*100})}>Fit scene to audio</button>
        <button type="button" className="btn btn-ghost btn-danger" disabled={busy} onClick={()=>onChange({...scene,audio:undefined})}>Remove</button></div>
      <details><summary>Add another clip</summary>
        <div className="grid2">
          <label className="field"><span className="fieldLabel">Pause before it (s)</span><input className="input" type="number" min="0" max="30" step="0.5" value={gap} disabled={busy} onChange={e=>{
            const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=0&&n<=30){setGap(n);}
          }}/></label>
        </div>
        <label className="dropZone">⤒ Append a voice clip<input aria-label="Append voice clip" type="file" accept="audio/*" disabled={busy} onChange={e=>{
          const file=e.target.files?.[0];if(file){void operation(signal=>appendVoice(scene.audio!,file,gap*1000,signal));}e.target.value='';
        }}/></label>
        <p className="hint">The new clip starts {(scene.audio.duration/1000+gap).toFixed(1)}s into this scene. Existing recordings are kept if joining fails.</p>
      </details>
    </>}
    <div className="error" role="status">{error}</div>
  </Card>;
}

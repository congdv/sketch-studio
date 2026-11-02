import { useEffect,useRef,useState } from 'react';
import type { Scene,SceneAudio } from '../engine/types';
import { generateVoice,mediaRequest,uploadAudio,appendVoice } from '../store/media';

interface Props{scene:Scene;onChange:(scene:Scene)=>void;onBusy:(busy:boolean)=>void}
export function NarrationPanel({scene,onChange,onBusy}:Props){
  const [busy,setBusy]=useState(false);const [recording,setRecording]=useState(false);const [error,setError]=useState('');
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
  return <details className="narrationPanel"><summary>Narration & audio {scene.audio?'· attached':''}</summary>
    <label>Script<textarea className="captionInput" value={scene.narration??''} disabled={busy} onChange={e=>onChange({...scene,narration:e.target.value})}/></label>
    <div className="row"><label className="fileButton">Upload voice<input type="file" accept="audio/*" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0];if(file){void operation(signal=>uploadAudio(file,file.name,'upload',signal));}e.target.value='';
    }}/></label><button disabled={busy&&!recording} onClick={()=>recording?recorder.current?.stop():void record()}>{recording?'Stop recording':'Record my voice'}</button></div>
    <div className="fields"><label>Voice provider<select disabled={busy} value={provider} onChange={e=>setProvider(e.target.value)}>
      <option value="openai">AI voice · OpenAI</option><option value="local" disabled={!status.local}>Local computer voice · offline</option>
    </select></label><label>AI voice<select disabled={busy||provider==='local'} value={voice} onChange={e=>setVoice(e.target.value)}>{['marin','cedar','coral','alloy','sage'].map(v=><option key={v}>{v}</option>)}</select></label></div>
    {provider==='openai'&&!status.openai&&<p className="hint">AI voice needs OPENAI_API_KEY in .env.local, then restart Studio. Recording, uploading, and local computer voice work without it.</p>}
    <button disabled={busy||!scene.narration?.trim()||(provider==='openai'&&!status.openai)} onClick={()=>void operation(signal=>generateVoice(scene.narration??'',provider,voice,signal))}>{busy&&!recording?'Processing audio…':'Generate narration'}</button>
    {provider==='openai'&&<p className="hint">AI-generated voice. Review the generated narration before publishing.</p>}
    {busy&&!recording&&<button onClick={()=>controller.current?.abort()}>Cancel audio operation</button>}
    {scene.audio&&<>
      <p>{scene.audio.name} · {(scene.audio.duration/1000).toFixed(1)}s</p>
      <audio controls src={`/api/media/audio/${scene.audio.id}`}/>
      <section className="timelinePanel">
        <strong>Add another recording</strong>
        <label>Pause before next clip (s)<input type="number" min="0" max="30" step="0.5" value={gap} disabled={busy} onChange={e=>{
          const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=0&&n<=30){setGap(n);}
        }}/></label>
        <label className="fileButton">Append voice clip<input aria-label="Append voice clip" type="file" accept="audio/*" disabled={busy} onChange={e=>{
          const file=e.target.files?.[0];if(file){void operation(signal=>appendVoice(scene.audio!,file,gap*1000,signal));}e.target.value='';
        }}/></label>
        <p className="hint">The new clip starts {(scene.audio.duration/1000+gap).toFixed(1)}s into this scene. The pause is inserted automatically. Existing recordings are kept if joining fails.</p>
      </section>
      <label>Volume<input type="range" min="0" max="1" step="0.05" value={scene.audio.volume} disabled={busy} onChange={e=>onChange({...scene,audio:{...scene.audio!,volume:Number(e.target.value)}})}/></label>
      {tooLong&&<p className="error">Narration is longer than this scene. Fit the scene before export.</p>}
      <div className="row"><button disabled={busy} onClick={()=>onChange({...scene,duration:Math.ceil((scene.audio!.duration+500)/100)*100})}>Fit scene to audio</button>
        <button disabled={busy} onClick={()=>onChange({...scene,audio:undefined})}>Remove narration</button></div>
    </>}
    <div className="error" role="status">{error}</div>
  </details>;
}

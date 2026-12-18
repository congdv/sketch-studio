import { useEffect,useRef,useState } from 'react';
import type { Project } from '../engine/types';
import { mediaRequest,type ExportJob } from '../store/media';
import { Button, Card } from './ui';
import { Variant } from './variant';
import { toSrt } from '../engine/subtitles';
import { fileSlug } from '../engine/filename';
import { exportSize, formatLimits, videoFormat, VideoFormat } from '../engine/format';

export function ExportPanel({project,duration}:{project:Project;duration:number}){
  const [job,setJob]=useState<ExportJob|null>(null);const [error,setError]=useState('');const [starting,setStarting]=useState(false);
  const active=useRef(true);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  useEffect(()=>{void mediaRequest<ExportJob|null>(`/exports?projectId=${encodeURIComponent(project.id)}`).then(value=>{
    if(active.current){setJob(current=>current??value);}
  }).catch(()=>{});},[project.id]);
  useEffect(()=>{
    if(job?.status!=='rendering'){return;}
    const timer=window.setInterval(()=>{void mediaRequest<ExportJob>(`/exports/${job.id}`).then(value=>{if(active.current){setJob(value);}}).catch(e=>{setError((e as Error).message);setJob(null);});},1000);
    return ()=>window.clearInterval(timer);
  },[job?.id,job?.status]);
  async function start(){setStarting(true);setError('');
    try{const value=await mediaRequest<ExportJob>('/exports',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(project)});if(active.current){setJob(value);}}
    catch(e){if(active.current){setError((e as Error).message);}}finally{if(active.current){setStarting(false);}}
  }
  const format=videoFormat(project.size);const short=format===VideoFormat.Short;
  const [frameW,frameH]=exportSize(project.size);const maxMinutes=formatLimits(format).maxDuration/60000;
  const tooLong=duration>formatLimits(format).maxDuration;const rendering=job?.status==='rendering';const done=job?.status==='complete';
  const narrated=project.scenes.filter(s=>s.audio).length;
  return <>
    <h2 className="panelTitle">{rendering?'Making your Short…':done?'Your Short is ready':'Export a Short'}</h2>
    <Card><div className="facts">
      <span>Size</span><span>{frameW} × {frameH} · {short?'portrait':'landscape'}</span>
      <span>Frames</span><span>30 per second · MP4</span>
      <span>Length</span><span>{(duration/1000).toFixed(1)}s {tooLong?<span className="error">over {maxMinutes} minutes</span>:<span className="ok">✓ under {maxMinutes} minutes</span>}</span>
      <span>Sound</span><span>{narrated} of {project.scenes.length} scenes narrated{project.music?' · music':''}{project.soundEffects?.enabled?' · motion effects':''}</span>
    </div></Card>
    <p className="hint">Artwork is fitted on {short?'portrait':'landscape'} paper without cropping. Includes narration, music, custom scene sounds, enabled motion sound effects and the animations from timeline preview.</p>
    {!rendering&&!done&&<Button variant={Variant.Primary} className="wide" disabled={starting||tooLong} onClick={()=>void start()}>{starting?'Starting…':'Make my Short'}</Button>}
    {tooLong&&<p className="error">Shorten this lesson to {maxMinutes} minutes or less.</p>}
    {rendering&&<Card>
      <div className="progress"><i style={{width:`${Math.round(job.progress*100)}%`}}/></div>
      <div className="bigPct">{Math.round(job.progress*100)}%</div>
      <Button variant={Variant.Text} onClick={()=>void mediaRequest(`/exports/${job.id}`,{method:'DELETE'})}>Cancel</Button>
    </Card>}
    {done&&<>
      <video controls src={`/api/media/exports/${job.id}/file`} preload="metadata"/>
      <a className="btn btn-success wide" href={`/api/media/exports/${job.id}/download`}>⤓ Download MP4</a>
      <Button variant={Variant.Text} disabled={starting||tooLong} onClick={()=>void start()}>Make it again</Button>
    </>}
    {project.scenes.some(s=>s.subtitles?.length)&&<Button variant={Variant.Ghost} onClick={()=>{
      // Subtitle file for YouTube's own captions, next to the burned-in ones.
      const url=URL.createObjectURL(new Blob([toSrt(project)],{type:'application/x-subrip'}));
      const a=document.createElement('a');a.href=url;a.download=`${fileSlug(project.name)}.srt`;a.click();URL.revokeObjectURL(url);
    }}>⤓ Download captions (.srt)</Button>}
    <div role="status" className="error">{error||job?.error}</div>
  </>;
}

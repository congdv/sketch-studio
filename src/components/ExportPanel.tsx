import { useEffect,useRef,useState } from 'react';
import type { Project } from '../engine/types';
import { mediaRequest,type ExportJob } from '../store/media';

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
  return <details className="exportPanel"><summary>Export YouTube Short</summary>
    <p>1080 × 1920 · 30 fps · MP4 · {(duration/1000).toFixed(1)}s</p>
    <p className="hint">Artwork is fitted on portrait paper without cropping. The download includes attached narration and the animations shown in timeline preview.</p>
    <button className="primary" disabled={starting||job?.status==='rendering'||duration>180000} onClick={()=>void start()}>{starting?'Starting…':job?.status==='rendering'?'Rendering video…':'Export MP4'}</button>
    {duration>180000&&<p className="error">Shorten this lesson to 3 minutes or less.</p>}
    {job?.status==='rendering'&&<><progress value={job.progress} max="1"/><p>{Math.round(job.progress*100)}%</p>
      <button onClick={()=>void mediaRequest(`/exports/${job.id}`,{method:'DELETE'})}>Cancel export</button></>}
    {job?.status==='complete'&&<><video controls src={`/api/media/exports/${job.id}/file`} preload="metadata"/>
      <a className="downloadLink" href={`/api/media/exports/${job.id}/download`}>Download MP4</a></>}
    <div role="status" className="error">{error||job?.error}</div>
  </details>;
}

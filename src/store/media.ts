import { workspaceFetch } from './workspace';
import type { SceneAudio } from '../engine/types';

export interface ExportJob{id:string;status:'rendering'|'complete'|'failed'|'cancelled';progress:number;error?:string;duration:number;name:string}
export async function mediaRequest<T>(path:string,options?:RequestInit):Promise<T>{
  const response=await workspaceFetch(`/api/media${path}`,options);const data=await response.json();
  if(!response.ok){throw new Error(data.error??'Media operation failed');}return data;
}
export async function uploadAudio(data:Blob,name:string,source:'upload'|'recording'|'music',signal:AbortSignal):Promise<SceneAudio>{
  return (await mediaRequest<{audio:SceneAudio}>('/audio',{method:'POST',headers:{'Content-Type':data.type||'application/octet-stream','X-File-Name':encodeURIComponent(name),'X-Audio-Source':source},body:data,signal})).audio;
}
export async function generateVoice(text:string,provider:string,voice:string,signal:AbortSignal):Promise<SceneAudio>{
  return (await mediaRequest<{audio:SceneAudio}>('/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,provider,voice}),signal})).audio;
}

export async function appendVoice(first:SceneAudio,file:File,gap:number,signal:AbortSignal):Promise<SceneAudio>{
  const second=await uploadAudio(file,file.name,'upload',signal);
  const result=await mediaRequest<{audio:SceneAudio}>('/audio/join',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({firstId:first.id,secondId:second.id,gap}),signal});
  return {...result.audio,volume:first.volume};
}

// Cloned voice (local F5-TTS).
export async function cloneStatus():Promise<{available:boolean;python:string}>{
  return mediaRequest('/clone');
}

export async function cloneSentence(text:string,refId:string,refText:string,speed:number,signal:AbortSignal):Promise<SceneAudio>{
  return (await mediaRequest<{audio:SceneAudio}>('/clone',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,refId,refText,speed}),signal})).audio;
}

export async function joinClips(ids:string[],gap:number,name:string,signal:AbortSignal):Promise<SceneAudio>{
  return (await mediaRequest<{audio:SceneAudio}>('/audio/join-many',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids,gap,name}),signal})).audio;
}

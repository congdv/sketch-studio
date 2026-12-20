import type { IncomingMessage,ServerResponse } from 'node:http';
import { workspaceId } from '../workspace.ts';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { createVoice,readAudio,saveAudio,joinAudio,joinMany } from './audio.ts';
import { cloneLine,cloneStatus,stopClone } from '../voice/f5.ts';
import { cancelExport,EXPORT_DIR,getExport,startExport,latestExport } from './export.ts';
import { fileSlug } from '../../src/engine/filename.ts';

// Projects are saved up to 20 MB (storage API), so export must take as much.
const MAX_PROJECT_BYTES=20_000_000;

async function body(req:IncomingMessage,max=2_000_000):Promise<Buffer>{
  const chunks:Buffer[]=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>max){throw new Error('Upload is too large');}chunks.push(Buffer.from(chunk));}
  return Buffer.concat(chunks);
}

// download: the file name to save as, or undefined to play inline.
async function serve(req:IncomingMessage,res:ServerResponse,path:string,type:string,download?:string){
  const info=await stat(path);let start=0;let end=info.size-1;let status=200;
  if(req.headers.range){
    const match=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    if(!match){res.writeHead(416);res.end();return;}
    start=Number(match[1]);end=match[2]?Math.min(end,Number(match[2])):end;
    if(start>end||start>=info.size){res.writeHead(416,{'Content-Range':`bytes */${info.size}`});res.end();return;}status=206;
  }
  res.writeHead(status,{'Content-Type':type,'Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':'no-store',
    ...(status===206?{'Content-Range':`bytes ${start}-${end}/${info.size}`} :{}),
    ...(download?{'Content-Disposition':`attachment; filename="${download}"`}:{})});
  const stream=createReadStream(path,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
}

export function mediaApi():Plugin{
  let voiceBusy=false;
  async function handle(req:IncomingMessage,res:ServerResponse,next:()=>void){
    if(!req.url?.startsWith('/api/media')){next();return;}
    const json=(code:number,value:unknown)=>{
      if(res.destroyed||res.headersSent){return;}res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));
    };
    const host=req.headers.host??'';
    if(!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)||(req.headers.origin&&req.headers.origin!==`http://${host}`)){
      json(403,{error:'Local same-origin requests only'});return;
    }
    if(req.headers['x-studio-workspace'] && req.headers['x-studio-workspace']!==workspaceId){
      json(409,{error:'Workspace changed. Reopen the original workspace before editing.'});return;
    }
    const path=new URL(req.url,`http://${host}`).pathname;
    const controller=new AbortController();res.on('close',()=>controller.abort());
    try{
      if(req.method==='GET'&&path==='/api/media/status'){json(200,{openai:!!process.env.OPENAI_API_KEY,local:process.platform==='darwin'});return;}
      if(req.method==='POST'&&path==='/api/media/audio'){
        const type=req.headers['content-type']??'';
        if(!type.startsWith('audio/')&&type!=='application/octet-stream'){throw new Error('Choose an audio file');}
        const requested=req.headers['x-audio-source'];
        const source=requested==='music'?'music':requested==='recording'?'recording':'upload';
        const name=decodeURIComponent(String(req.headers['x-file-name']??'Narration'));
        json(200,{audio:await saveAudio(await body(req,50_000_000),name,source,controller.signal)});return;
      }
      if(req.method==='POST'&&path==='/api/media/audio/join'){
        if(!req.headers['content-type']?.startsWith('application/json')){throw new Error('JSON required');}
        const input=JSON.parse((await body(req)).toString());
        json(200,{audio:await joinAudio(input.firstId,input.secondId,input.gap,controller.signal)});return;
      }
      if(req.method==='POST'&&path==='/api/media/audio/join-many'){
        if(!req.headers['content-type']?.startsWith('application/json')){throw new Error('JSON required');}
        const input=JSON.parse((await body(req)).toString());
        json(200,{audio:await joinMany(input.ids,input.gap,String(input.name??'Narration').slice(0,120),controller.signal)});return;
      }
      // Cloned voice (local F5-TTS): status, then one sentence per request.
      if(req.method==='GET'&&path==='/api/media/clone'){json(200,{...await cloneStatus(),workspaceId});return;}
      if(req.method==='POST'&&path==='/api/media/clone'){
        if(!req.headers['content-type']?.startsWith('application/json')){throw new Error('JSON required');}
        const input=JSON.parse((await body(req)).toString());
        json(200,{audio:await cloneLine(input,controller.signal)});return;
      }
      const audio=/^\/api\/media\/audio\/([^/]+)$/.exec(path);
      if(req.method==='GET'&&audio){const a=await readAudio(audio[1]);await serve(req,res,a.path,'audio/wav');return;}
      if(req.method==='POST'&&path==='/api/media/voice'){
        if(voiceBusy){throw new Error('Another voice generation is running');}
        if(!req.headers['content-type']?.startsWith('application/json')){throw new Error('JSON required');}
        const input=JSON.parse((await body(req)).toString());
        if(!['local','openai'].includes(input.provider)){throw new Error('Choose a voice provider');}
        voiceBusy=true;
        try{json(200,{audio:await createVoice(input.text,input.provider,input.voice,controller.signal)});}finally{voiceBusy=false;}return;
      }
      if(req.method==='POST'&&path==='/api/media/exports'){
        if(!req.headers['content-type']?.startsWith('application/json')){throw new Error('JSON required');}
        json(202,await startExport(JSON.parse((await body(req,MAX_PROJECT_BYTES)).toString())));return;
      }
      if(req.method==='GET'&&path==='/api/media/exports'){
        const id=new URL(req.url,`http://${host}`).searchParams.get('projectId')??'';
        if(id.length>200){throw new Error('Invalid project ID');}json(200,await latestExport(id));return;
      }
      const job=/^\/api\/media\/exports\/([^/]+)(?:\/(file|download))?$/.exec(path);
      if(job){
        const value=await getExport(job[1]);
        if(req.method==='DELETE'){cancelExport(value.id);json(200,{cancelled:true});return;}
        if(req.method==='GET'&&!job[2]){json(200,value);return;}
        if(req.method==='GET'&&job[2]&&value.status==='complete'){
          await serve(req,res,join(EXPORT_DIR,`${value.id}.mp4`),'video/mp4',job[2]==='download'?`${fileSlug(value.name)}.mp4`:undefined);return;
        }
      }
      json(404,{error:'Media not found'});
    }catch(e){json(400,{error:(e as Error).message.slice(0,1000)});}
  }
  return {name:'sketch-studio-media',
    // Free the F5 voice worker when the server closes, including Vite restarts.
    configureServer(s){s.middlewares.use((req,res,next)=>{void handle(req,res,next);});s.httpServer?.once('close',stopClone);},
    configurePreviewServer(s){s.middlewares.use((req,res,next)=>{void handle(req,res,next);});},
  };
}

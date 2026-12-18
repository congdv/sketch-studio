import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, rm, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { once } from 'node:events';
import { compileTimeline } from '../../src/engine/timeline.ts';
import type { Project,BackgroundMusic } from '../../src/engine/types.ts';
import { readAudio } from './audio.ts';
import { FFMPEG, MEDIA_ROOT, UUID } from './process.ts';
import { exportProject } from './validate.ts';
import { renderPixels } from './render.ts';
import { soundEvents } from '../../src/engine/sounds.ts';
import { effectMix } from './soundMix.ts';
import { exportSize, formatLimits, videoFormat } from '../../src/engine/format.ts';


export const EXPORT_DIR=join(MEDIA_ROOT,'exports');
export interface ExportJob {id:string;projectId?:string;status:'rendering'|'complete'|'failed'|'cancelled';progress:number;error?:string;name:string;duration:number}
const jobs=new Map<string,ExportJob>();
const controllers=new Map<string,AbortController>();

// Frame size follows the canvas: portrait Short or landscape long video.
function defaultOptions(project:Project){
  const [width,height]=exportSize(project.size);
  return {width,height,fps:30};
}

export async function encodeProject(project:Project,path:string,signal:AbortSignal,onProgress:(n:number)=>void,
  options=defaultOptions(project)):Promise<void>{
  const timeline=compileTimeline(project);
  const args=['-nostdin','-y','-v','error','-f','rawvideo','-pixel_format','rgba','-video_size',`${options.width}x${options.height}`,'-framerate',String(options.fps),'-i','pipe:0'];
  const clips:{offset:number;volume:number;music?:BackgroundMusic;end?:number}[]=[];
  for(const s of timeline.scenes){
    if(!s.scene.audio){continue;}
    const asset=await readAudio(s.scene.audio.id);
    if(asset.audio.duration>s.duration+50){throw new Error(`Scene ${s.index+1}: narration is longer than the scene. Use Fit scene to audio.`);}
    args.push('-i',asset.path);clips.push({offset:s.offset,volume:s.scene.audio.volume});
  }
  if(project.music){
    const music=project.music;const asset=await readAudio(music.id);
    if(music.loop){args.push('-stream_loop','-1');}
    args.push('-i',asset.path);
    clips.push({offset:0,volume:music.volume,music,end:music.loop?timeline.duration:Math.min(timeline.duration,asset.audio.duration)});
  }
  const events = soundEvents(project);
  const assets = new Map<string, string>();
  for (const event of events) {
    if (event.kind !== 'custom') { continue; }
    if (!assets.has(event.audioId)) {
      const asset = await readAudio(event.audioId);
      assets.set(event.audioId, asset.path);
      // Stored media duration wins over editable project metadata.
      for (const cue of events) {
        if (cue.kind === 'custom' && cue.audioId === event.audioId) { cue.duration = Math.min(cue.duration, asset.audio.duration); }
      }
    }
  }
  const effects=effectMix(events,clips.length+1,assets);
  args.push(...effects.inputs);
  if(clips.length||effects.labels.length){
    const filters=clips.map((c,i)=>{
      if(!c.music){return `[${i+1}:a]volume=${c.volume},adelay=${Math.round(c.offset)}:all=1[a${i}]`;}
      const end=c.end!/1000;const fades:string[]=[];
      if(c.music.fadeIn){fades.push(`afade=t=in:st=0:d=${Math.min(c.music.fadeIn/1000,end)}`);}
      if(c.music.fadeOut){const fade=Math.min(c.music.fadeOut/1000,end);fades.push(`afade=t=out:st=${end-fade}:d=${fade}`);}
      return `[${i+1}:a]atrim=duration=${end},asetpts=PTS-STARTPTS,volume=${c.volume}${fades.length?','+fades.join(','):''}[a${i}]`;
    });
    filters.push(...effects.filters);
    const labels=[...clips.map((_,i)=>`[a${i}]`),...effects.labels];
    const limiter=effects.labels.length?',alimiter=limit=0.95:level=false:latency=true':project.music?',alimiter=limit=0.95:level=false':'';
    filters.push(`${labels.join('')}amix=inputs=${labels.length}:normalize=0${limiter},apad[audio]`);
    args.push('-filter_complex',filters.join(';'),'-map','0:v:0','-map','[audio]','-c:a','aac','-b:a','192k','-ar','48000');
  }else{args.push('-an');}
  args.push('-t',String(timeline.duration/1000),'-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart',path);
  if(signal.aborted){throw new Error('Cancelled');}
  const child=spawn(FFMPEG,args,{stdio:['pipe','ignore','pipe'],shell:false,signal});
  let errors='';
  child.stderr.on('data',(b:Buffer)=>{errors=(errors+b.toString()).slice(-3000);});
  child.stdin.on('error',()=>{});
  const done=new Promise<void>((resolve,reject)=>{
    child.once('error',reject);child.once('close',code=>code===0?resolve():reject(new Error(errors||'Video encoding failed')));
  });
  void done.catch(()=>{});
  try{
    let lastSvg='';let pixels:Buffer|undefined;
    const frames=Math.ceil(timeline.duration/1000*options.fps);
    for(let f=0;f<frames;f++){
      if(signal.aborted){throw new Error('Cancelled');}
      const svg=timeline.frame(f/options.fps*1000,options.width,options.height);
      if(svg!==lastSvg){
        pixels=await renderPixels(svg);lastSvg=svg;
      }
      if(child.exitCode!==null){await done;throw new Error('Encoder ended early');}
      if(!child.stdin.write(pixels!)){await Promise.race([once(child.stdin,'drain'),done.then(()=>{throw new Error('Encoder ended early');})]);}
      onProgress((f+1)/frames*0.98);
    }
    child.stdin.end();await done;onProgress(1);
  }catch(e){child.kill('SIGKILL');await done.catch(()=>{});await rm(path,{force:true});throw e;}
}

export async function startExport(value:unknown):Promise<ExportJob>{
  if(controllers.size){throw new Error('An export is already running');}
  const project=exportProject(value);const timeline=compileTimeline(project);
  await mkdir(EXPORT_DIR,{recursive:true});
  const id=crypto.randomUUID();const controller=new AbortController();
  const job:ExportJob={id,projectId:project.id,status:'rendering',progress:0,name:project.name,duration:timeline.duration};
  const timeout=setTimeout(()=>controller.abort(),formatLimits(videoFormat(project.size)).exportTimeout);
  jobs.set(id,job);controllers.set(id,controller);
  void encodeProject(project,join(EXPORT_DIR,`${id}.mp4`),controller.signal,n=>{job.progress=n;})
    .then(()=>{job.status='complete';})
    .catch(e=>{job.status=controller.signal.aborted?'cancelled':'failed';job.error=(e as Error).message;})
    .finally(async()=>{clearTimeout(timeout);controllers.delete(id);await writeFile(join(EXPORT_DIR,`${id}.json`),JSON.stringify(job)).catch(()=>{});});
  return {...job};
}

export async function getExport(id:string):Promise<ExportJob>{
  if(!UUID.test(id)){throw new Error('Invalid export ID');}
  return jobs.get(id)??JSON.parse(await readFile(join(EXPORT_DIR,`${id}.json`),'utf8'));
}

export function cancelExport(id:string):void{controllers.get(id)?.abort();}

export async function latestExport(projectId:string):Promise<ExportJob|null>{
  const running=[...jobs.values()].filter(j=>j.projectId===projectId&&j.status==='rendering').at(-1);
  if(running){return running;}
  const files=(await readdir(EXPORT_DIR).catch(()=>[])).filter(f=>f.endsWith('.json')&&UUID.test(f.slice(0,-5)));
  const candidates=await Promise.all(files.map(async file=>{
    try{const path=join(EXPORT_DIR,file);return {job:JSON.parse(await readFile(path,'utf8')) as ExportJob,modified:(await stat(path)).mtimeMs};}catch{return null;}
  }));
  return candidates.filter(c=>c&&c.job.projectId===projectId).sort((a,b)=>b!.modified-a!.modified)[0]?.job??null;
}

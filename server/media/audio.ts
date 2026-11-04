import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { FFMPEG, MEDIA_ROOT, run, UUID } from './process.ts';
import type { SceneAudio } from '../../src/engine/types.ts';
import { openaiVoice } from './voice.ts';

export const AUDIO_DIR=join(MEDIA_ROOT,'audio');

export function wavDuration(data:Buffer):number{
  if(data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WAVE'){throw new Error('Invalid WAV audio');}
  let rate=0;let size=0;
  for(let pos=12;pos+8<=data.length;){
    const tag=data.toString('ascii',pos,pos+4);const length=data.readUInt32LE(pos+4);
    if(tag==='fmt '&&length>=16){rate=data.readUInt32LE(pos+16);}
    if(tag==='data'){size=Math.min(length,data.length-pos-8);break;}
    pos+=8+length+(length%2);
  }
  if(!rate||!size){throw new Error('Audio contains no playable samples');}
  return size/rate*1000;
}

export async function readAudio(id:string):Promise<{audio:SceneAudio;path:string}>{
  if(!UUID.test(id)){throw new Error('Invalid audio ID');}
  const audio:SceneAudio=JSON.parse(await readFile(join(AUDIO_DIR,`${id}.json`),'utf8'));
  return {audio,path:join(AUDIO_DIR,`${id}.wav`)};
}

export async function saveAudio(data:Buffer,name:string,source:SceneAudio['source'],signal?:AbortSignal):Promise<SceneAudio>{
  await mkdir(AUDIO_DIR,{recursive:true});
  const id=crypto.randomUUID();const input=join(AUDIO_DIR,`${id}.input`);const output=join(AUDIO_DIR,`${id}.wav`);
  try{
    await writeFile(input,data);
    const maxSeconds=source==='music'?600:180;
    await run(FFMPEG,['-nostdin','-y','-v','error','-i',input,'-vn','-t',String(maxSeconds+1),'-ac','2','-ar','48000','-c:a','pcm_s16le',output],signal);
    const duration=wavDuration(await readFile(output));
    if(duration>maxSeconds*1000){throw new Error(`Audio must be no longer than ${maxSeconds/60} minutes`);}
    const audio:SceneAudio={id,name:name.slice(0,120),source,duration,volume:1};
    await writeFile(join(AUDIO_DIR,`${id}.json`),JSON.stringify(audio));
    return audio;
  }catch(e){await rm(output,{force:true});throw e;}
  finally{await rm(input,{force:true});}
}

const MAX_CLIPS=200;
const MAX_NARRATION_MS=180000;

// Join sentence clips in order with the same pause between them, in one ffmpeg pass.
export async function joinMany(ids:string[],gap:number,name:string,signal:AbortSignal):Promise<SceneAudio>{
  if(!Array.isArray(ids)||!ids.length||ids.length>MAX_CLIPS){throw new Error(`Join 1–${MAX_CLIPS} clips`);}
  if(!Number.isFinite(gap)||gap<0||gap>30000){throw new Error('Pause gap must be between 0 and 30 seconds');}
  const clips=await Promise.all(ids.map(readAudio));
  const total=clips.reduce((sum,c)=>sum+c.audio.duration,0)+gap*(clips.length-1);
  if(total>MAX_NARRATION_MS){throw new Error('Combined narration must be no longer than 3 minutes');}
  const file=join(AUDIO_DIR,`${crypto.randomUUID()}.joined.wav`);
  // [0:a]apad=pad_dur=0.5[a0];[1:a]apad...[a1];[2:a]anull[a2];[a0][a1][a2]concat=n=3:v=0:a=1[out]
  const pads=clips.map((_,i)=>i<clips.length-1&&gap>0?`[${i}:a]apad=pad_dur=${gap/1000}[a${i}]`:`[${i}:a]anull[a${i}]`).join(';');
  const filter=`${pads};${clips.map((_,i)=>`[a${i}]`).join('')}concat=n=${clips.length}:v=0:a=1[out]`;
  try{
    await run(FFMPEG,['-nostdin','-y','-v','error',...clips.flatMap(c=>['-i',c.path]),'-filter_complex',filter,'-map','[out]',file],signal);
    return await saveAudio(await readFile(file),name,'clone',signal);
  }finally{await rm(file,{force:true});}
}

export async function joinAudio(firstId:string,secondId:string,gap:number,signal:AbortSignal):Promise<SceneAudio>{
  if(!Number.isFinite(gap)||gap<0||gap>30000){throw new Error('Pause gap must be between 0 and 30 seconds');}
  const first=await readAudio(firstId);const second=await readAudio(secondId);
  if(first.audio.duration+gap+second.audio.duration>180000){throw new Error('Combined narration must be no longer than 3 minutes');}
  const file=join(AUDIO_DIR,`${crypto.randomUUID()}.joined.wav`);
  const filter=gap>0?`[0:a]apad=pad_dur=${gap/1000}[first];[first][1:a]concat=n=2:v=0:a=1[out]`
    :'[0:a][1:a]concat=n=2:v=0:a=1[out]';
  try{
    await run(FFMPEG,['-nostdin','-y','-v','error','-i',first.path,'-i',second.path,'-filter_complex',filter,'-map','[out]',file],signal);
    return await saveAudio(await readFile(file),`${first.audio.name} + ${second.audio.name}`,'upload',signal);
  }finally{await rm(file,{force:true});}
}

export async function createVoice(text:string,provider:'local'|'openai',voice:string,signal:AbortSignal):Promise<SceneAudio>{
  if(typeof text!=='string'||!text.trim()||text.length>6000){throw new Error('Narration needs 1–6000 characters');}
  if(provider==='openai'){
    const pcm=await openaiVoice(text,voice,signal);
    const header=Buffer.alloc(44);header.write('RIFF');header.writeUInt32LE(36+pcm.length,4);header.write('WAVEfmt ',8);
    header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(24000,24);
    header.writeUInt32LE(48000,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(pcm.length,40);
    return saveAudio(Buffer.concat([header,pcm]),`AI narration (${voice})`,'openai',signal);
  }
  if(provider!=='local'||process.platform!=='darwin'){throw new Error('Local computer voice is available on macOS only');}
  await mkdir(AUDIO_DIR,{recursive:true});
  const file=join(AUDIO_DIR,`${crypto.randomUUID()}.aiff`);
  try{
    await run('/usr/bin/say',['-v','Samantha','-r','155','-o',file,'--',text],signal);
    return await saveAudio(await readFile(file),'Local computer narration','local',signal);
  }finally{await rm(file,{force:true});}
}

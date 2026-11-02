import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import ffmpeg from 'ffmpeg-static';

export const MEDIA_ROOT=resolve(process.env.STUDIO_MEDIA_DIR??'.studio-media');
export const FFMPEG=ffmpeg as unknown as string;
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function run(command:string,args:string[],signal?:AbortSignal):Promise<string>{
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{stdio:['ignore','ignore','pipe'],shell:false,signal});
    let error='';
    child.stderr.on('data',(b:Buffer)=>{error=(error+b.toString()).slice(-3000);});
    child.on('error',reject);
    child.on('close',code=>code===0?resolve(error):reject(new Error(signal?.aborted?'Cancelled':error||'Media operation failed')));
  });
}

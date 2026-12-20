import './temporary-media.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { saveAudio,readAudio,wavDuration } from '../server/media/audio.ts';
import { encodeProject } from '../server/media/export.ts';
import { exportProject } from '../server/media/validate.ts';
import { FFMPEG,MEDIA_ROOT,run } from '../server/media/process.ts';
import { openaiVoice } from '../server/media/voice.ts';
import type { Project } from '../src/engine/types.ts';

test('media fixtures use a private temporary directory', () => {
  assert.ok(MEDIA_ROOT.startsWith(join(tmpdir(), 'studio-test-media-')), MEDIA_ROOT);
});

function tone(){
  const samples=24000;const data=Buffer.alloc(44+samples*2);
  data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);
  data.writeUInt16LE(1,20);data.writeUInt16LE(1,22);data.writeUInt32LE(24000,24);data.writeUInt32LE(48000,28);
  data.writeUInt16LE(2,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(samples*2,40);
  for(let i=0;i<samples;i++){data.writeInt16LE(Math.round(Math.sin(i/24000*440*Math.PI*2)*1000),44+i*2);}return data;
}

test('uploaded audio normalizes and muxes into a real animated H.264/AAC MP4',async()=>{
  assert.equal(wavDuration(tone()),1000);
  const audio=await saveAudio(tone(),'Test tone','upload');
  assert.ok(Math.abs(audio.duration-1000)<10);
  const stored=await readAudio(audio.id);assert.equal(stored.audio.name,'Test tone');
  const project:Project={id:'test',name:'Smoke test',size:[200,300],scenes:[{duration:1000,caption:'Hello',audio,elements:[{type:'rect',x:20,y:30,w:100,h:100,fill:'red'}]}]};
  const dir=await mkdtemp(join(tmpdir(),'studio-encode-'));const output=join(dir,'test.mp4');
  try{
    let progress=0;await encodeProject(exportProject(project),output,new AbortController().signal,n=>{progress=n;},{width:108,height:192,fps:5});
    assert.equal(progress,1);
    const info=await run(FFMPEG,['-i',output,'-f','null','-']);
    assert.match(info,/Video: h264/);assert.match(info,/108x192/);assert.match(info,/Audio: aac/);assert.match(info,/48000 Hz/);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('media IDs and invalid geometry are rejected before encoding',async()=>{
  await assert.rejects(readAudio('../../private'),/Invalid audio ID/);
  assert.throws(()=>exportProject({size:[NaN,300],scenes:[]}),/Invalid project/);
  assert.throws(()=>exportProject({name:'Test',size:[200,300],scenes:[{duration:200000,caption:'',elements:[]}]}),/duration/);
});

test('AI speech reports missing configuration without a network request',{skip:!!process.env.OPENAI_API_KEY},async()=>{
  await assert.rejects(openaiVoice('Hello','marin',new AbortController().signal),/OPENAI_API_KEY/);
});

test('export loops background music beyond the narration clip',async()=>{
  const narration=await saveAudio(tone(),'Narration fixture','upload');
  const asset=await saveAudio(tone(),'Music fixture','music');
  const music={...asset,volume:0.2,loop:true,fadeIn:100,fadeOut:100};
  const p:Project={id:'music-test',name:'Music test',size:[200,300],music,scenes:[{caption:'',duration:2000,audio:narration,elements:[]}]};
  const dir=await mkdtemp(join(tmpdir(),'studio-music-'));const output=join(dir,'mixed.mp4');
  try{
    await encodeProject(exportProject(p),output,new AbortController().signal,()=>{},{width:108,height:192,fps:5});
    const info=await run(FFMPEG,['-ss','1.3','-i',output,'-t','0.2','-vn','-af','volumedetect','-f','null','-']);
    const volume=/mean_volume: ([-\d.]+) dB/.exec(info);
    assert.ok(volume,'Music should remain audible after the one-second narration ends');
    assert.ok(Number(volume[1])>-80);
  }finally{await rm(dir,{recursive:true,force:true});}
});

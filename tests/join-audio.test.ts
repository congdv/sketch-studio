import './temporary-media.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {saveAudio,joinAudio,joinMany,readAudio} from '../server/media/audio.ts';

function tone(){
  const data=Buffer.alloc(44+48000);data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);
  data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(1,22);data.writeUInt32LE(24000,24);data.writeUInt32LE(48000,28);
  data.writeUInt16LE(2,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(48000,40);
  for(let i=0;i<24000;i++){data.writeInt16LE(Math.round(Math.sin(i*440*2*Math.PI/24000)*1000),44+i*2);}return data;
}

test('joining separate recordings inserts exactly two seconds of silence',async()=>{
  const first=await saveAudio(tone(),'First recording','upload');
  const second=await saveAudio(tone(),'Closing line','upload');
  const joined=await joinAudio(first.id,second.id,2000,new AbortController().signal);
  assert.equal(joined.duration,4000);
  const data=await readFile((await readAudio(joined.id)).path);
  const at=data.indexOf(Buffer.from('data'))+8;
  assert.ok(at>=8);
  const sample=(seconds:number)=>data.readInt16LE(at+Math.floor(seconds*48000)*4);
  assert.equal(sample(1.5),0);
  assert.equal(sample(2.5),0);
  assert.notEqual(sample(3.101),0);
  assert.equal((await readAudio(first.id)).audio.duration,1000);
});

test('joining rejects invalid IDs and gaps before reading audio',async()=>{
  await assert.rejects(joinAudio('../file','bad',2000,new AbortController().signal),/Invalid audio ID/);
  await assert.rejects(joinAudio('a','b',-1,new AbortController().signal),/gap/i);
});

test('a zero-second gap joins clips directly',async()=>{
  const first=await saveAudio(tone(),'First','upload');
  const second=await saveAudio(tone(),'Second','upload');
  const joined=await joinAudio(first.id,second.id,0,new AbortController().signal);
  assert.equal(joined.duration,2000);
});

test('joinMany puts several sentence clips one after another with pauses',async()=>{
  const clips=[await saveAudio(tone(),'One','clone'),await saveAudio(tone(),'Two','clone'),await saveAudio(tone(),'Three','clone')];
  const joined=await joinMany(clips.map(c=>c.id),500,'Scene narration',new AbortController().signal);
  assert.equal(joined.duration,4000,'three 1s clips and two 0.5s pauses');
  assert.equal(joined.name,'Scene narration');
  await assert.rejects(joinMany([],500,'x',new AbortController().signal),/clip/);
  await assert.rejects(joinMany(['../x'],0,'x',new AbortController().signal),/Invalid audio ID/);
});

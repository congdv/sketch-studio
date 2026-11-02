import { test } from 'node:test';
import assert from 'node:assert/strict';
import { musicAt } from '../src/engine/music.ts';
import { exportProject } from '../server/media/validate.ts';
import type { BackgroundMusic } from '../src/engine/types.ts';

const track:BackgroundMusic={id:'11111111-1111-4111-8111-111111111111',name:'Music',source:'music',duration:2000,volume:0.2,loop:true,fadeIn:1000,fadeOut:1000};
test('music loops across scenes and fades over the full lesson',()=>{
  assert.equal(musicAt(track,500,8000).volume,0.1);
  assert.equal(musicAt(track,2500,8000).position,500);
  assert.equal(musicAt(track,7500,8000).volume,0.1);
  assert.equal(musicAt(track,8000,8000).volume,0);
});
test('a non-looping track fades at its own end and then stays silent',()=>{
  const single={...track,loop:false};
  assert.equal(musicAt(single,1500,8000).volume,0.1);
  assert.equal(musicAt(single,2500,8000).volume,0);
});
test('export rejects invalid background volume, IDs and fades',()=>{
  const p={id:'p',name:'Lesson',size:[200,300],scenes:[{duration:1000,caption:'',elements:[]}]};
  for(const bad of [{...track,volume:NaN},{...track,id:'../file'},{...track,fadeOut:-1},{...track,loop:'yes'}]){
    assert.throws(()=>exportProject({...p,music:bad}),/background music/i);
  }
});

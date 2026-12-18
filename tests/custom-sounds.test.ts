import test from 'node:test';
import assert from 'node:assert/strict';
import { soundEvents } from '../src/engine/sounds.ts';
import { parseProject } from '../src/engine/validate.ts';
import { exportProject } from '../server/media/validate.ts';
import type { Project } from '../src/engine/types.ts';
const id='11111111-1111-4111-8111-111111111111';
function fixture(): Project { return {id:'custom',name:'Custom',size:[100,100],scenes:[{caption:'',duration:1000,elements:[]},{caption:'',duration:1000,elements:[],sounds:[{id,name:'Wing flap',source:'upload',start:800,duration:500,volume:.3}]}]} as Project; }
test('custom clips play independently of motion effects and stop at scene boundaries',()=>{
  const p=fixture();
  assert.deepEqual(soundEvents(p),[{kind:'custom',audioId:id,start:1800,duration:200,volume:.3}]);
  p.soundEffects={enabled:false,volume:0};
  assert.equal(soundEvents(p).length,1);
});
test('custom clips reject invalid media IDs, timing, duration and gain before save or export',()=>{
  for(const patch of [{id:'../../outside'},{start:-1},{start:Infinity},{duration:0},{duration:NaN},{volume:2},{volume:-1}]){
    const p=fixture();Object.assign(p.scenes[1].sounds![0],patch);
    assert.throws(()=>parseProject(JSON.stringify(p)),/sound/i);
    assert.throws(()=>exportProject(p),/sound/i);
  }
});
test('custom sound arrays are bounded and silent clips are omitted',()=>{
 const p=fixture();p.scenes[1].sounds![0].volume=0;assert.deepEqual(soundEvents(p),[]);
 p.scenes[1].sounds=Array(51).fill(p.scenes[1].sounds![0]);
 assert.throws(()=>exportProject(p),/sound/i);
});

test('fit scene keeps custom audio content rather than cutting it off', async () => {
  const {fitScene} = await import('../src/engine/timeline.ts');
  const p=fixture();p.scenes[1].sounds![0].start=2000;
  assert.equal(fitScene(p.scenes[1]).duration,3000);
});

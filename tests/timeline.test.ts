import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileTimeline, motionAt, sceneDuration } from '../src/engine/timeline.ts';
import type { Project } from '../src/engine/types.ts';

const project: Project = { id:'test',name:'Test',size:[400,400],paper:'plain',scenes:[
  {duration:2000,caption:'',elements:[{type:'rect',x:20,y:20,w:100,h:100,stroke:'blue',fill:'none',animation:{entrance:'fade',start:500,duration:500,motion:'none',amount:3,period:2000}}]},
  {duration:1000,inherit:true,caption:'<safe & sound>',elements:[{type:'text',x:20,y:200,text:'<script>unsafe</script>',animation:{entrance:'none',start:0,duration:500,motion:'none',amount:3,period:2000}}]},
]};

test('timeline respects independent element start times and scene boundaries',()=>{
  const t=compileTimeline(project);
  assert.equal(t.duration,3000);
  assert.equal(t.locate(1999).index,0);
  assert.equal(t.locate(2000).index,1);
  assert.equal(t.locate(3000).index,1);
  assert.ok(t.frame(0).includes('opacity="0"'));
  assert.ok(t.frame(750).includes('opacity="0.5"'));
});

test('frames are deterministic and inherited elements remain visible',()=>{
  const t=compileTimeline(project);
  assert.equal(t.frame(750),t.frame(750));
  assert.ok(t.frame(2500).includes('#2f55b8'));
  assert.ok(!t.frame(2500).includes('<script>'));
  assert.ok(t.frame(2500).includes('&lt;script&gt;'));
});

test('motion starts only after the entrance and repeats predictably',()=>{
  const animation={entrance:'grow' as const,start:1000,duration:1000,motion:'sway' as const,amount:5,period:2000};
  assert.equal(motionAt(animation,500).progress,0);
  assert.equal(motionAt(animation,1500).progress,0.5);
  assert.equal(motionAt(animation,2500).rotation,5);
  assert.ok(Math.abs(motionAt(animation,3500).rotation+5)<0.0001);
});

test('legacy hold-based scenes include drawing time',()=>{
  assert.ok(sceneDuration({caption:'',hold:1800,elements:[{type:'text',x:0,y:30,text:'Hello'}]})>1800);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendTimed, appearTogether, compileTimeline, shiftTiming, fitScene, elementAnimations, elementOrder, moveInOrder, motionAt, retime, sceneDuration } from '../src/engine/timeline.ts';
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

test('element order ranks by start time and shares a number on ties',()=>{
  const anim=(start:number)=>({entrance:'fade' as const,start,duration:300,motion:'none' as const,amount:3,period:2000});
  const rect=(start?:number)=>({type:'rect' as const,x:0,y:0,w:10,h:10,...(start===undefined?{}:{animation:anim(start)})});
  const marks=elementOrder({duration:4000,caption:'',elements:[rect(),rect(1000),rect(500),rect(1000)]});
  assert.deepEqual(marks.map(m=>m.order),[1,3,2,3]);
  assert.deepEqual(marks.map(m=>m.startMs).slice(1),[1000,500,1000]);
  assert.equal(marks[0].startMs,0);
});

const timed=(start:number)=>({type:'rect' as const,x:0,y:0,w:10,h:10,animation:{entrance:'fade' as const,start,duration:300,motion:'none' as const,amount:3,period:2000}});

test('moveInOrder moves a shape into another shape\'s time slot',()=>{
  const scene={duration:4000,caption:'',elements:[timed(1000),timed(500),timed(2000)]};
  // Appearance order is B(500), A(1000), C(2000). Move C to the front.
  const moved=moveInOrder(scene,2,0);
  const marks=elementOrder({...scene,elements:moved});
  assert.deepEqual(marks.map(m=>m.startMs),[2000,1000,500]);
  assert.deepEqual(marks.map(m=>m.order),[3,2,1]);
});

test('moveInOrder works on automatic shapes and keeps array order',()=>{
  const rect={type:'rect' as const,x:0,y:0,w:10,h:10};
  const scene={duration:4000,caption:'',elements:[rect,{...rect,x:5}]};
  const before=elementOrder(scene);
  const moved=moveInOrder(scene,1,0);
  assert.deepEqual(moved.map(e=>e.type==='rect'?e.x:-1),[0,5]);
  const after=elementOrder({...scene,elements:moved});
  assert.deepEqual(after.map(m=>m.startMs),[before[1].startMs,before[0].startMs]);
  assert.deepEqual(after.map(m=>m.order),[2,1]);
});

test('moveInOrder leaves shapes untouched when nothing moves',()=>{
  const scene={duration:4000,caption:'',elements:[timed(0),timed(500)]};
  assert.deepEqual(moveInOrder(scene,1,1),scene.elements);
});

test('elementAnimations returns own animation or the array-order stagger',()=>{
  const rect={type:'rect' as const,x:0,y:0,w:10,h:10};
  const scene={duration:4000,caption:'',elements:[rect,timed(1500),rect]};
  const anims=elementAnimations(scene);
  assert.equal(anims.length,3);
  assert.equal(anims[1].start,1500);
  assert.deepEqual(anims.map(a=>a.start),elementOrder(scene).map(m=>m.startMs));
  assert.ok(anims[2].start>anims[0].start);
});

test('retime moves one entrance and leaves other shapes alone',()=>{
  const rect={type:'rect' as const,x:0,y:0,w:10,h:10};
  const scene={duration:4000,caption:'',elements:[rect,rect]};
  const before=elementAnimations(scene);
  const moved=retime(scene,0,1234);
  const after=elementAnimations({...scene,elements:moved});
  assert.equal(after[0].start,1200);
  assert.equal(after[0].duration,before[0].duration);
  assert.deepEqual(after[1],before[1]);
  assert.equal(moved[1],scene.elements[1]);
});

test('retime keeps the entrance inside the scene',()=>{
  const scene={duration:4000,caption:'',elements:[timed(500)]};
  assert.equal(elementAnimations({...scene,elements:retime(scene,0,-300)})[0].start,0);
  assert.equal(elementAnimations({...scene,elements:retime(scene,0,9000)})[0].start,3700);
});

test('component parts keep their own timing, squeezed only to finish by the scene end', () => {
  const anim = (start: number, duration: number) => ({ entrance: 'draw' as const, start, duration, motion: 'none' as const, amount: 3, period: 2400 });
  const part = (text: string, start: number) => ({ type: 'text' as const, x: 10, y: 40, text, animation: anim(start, 700) });
  const shown = (frame: string, word: string) => new RegExp(`<g opacity="1"><text[^>]*>${word}<`).test(frame);
  const copy = (parts: ReturnType<typeof part>[]) => ({ type: 'group' as const, id: 'c', componentId: 'c', name: 'Map', size: [200, 200] as [number, number],
    x: 0, y: 0, scale: 1, rotation: 0, elements: parts, animation: anim(500, 500) });
  const scene = (parts: ReturnType<typeof part>[]) => compileTimeline({ id: 'p', name: 'P', size: [400, 400], paper: 'plain',
    scenes: [{ duration: 3000, caption: '', elements: [copy(parts)] }] });

  // Fits: a part timed 1.5s after the copy appears starts at 2.0s scene time, as set (e.g. to a CC line).
  const fits = scene([part('FIRST', 0), part('CUE', 1500)]);
  assert.ok(!shown(fits.frame(1900), 'CUE'));
  assert.ok(shown(fits.frame(2800), 'CUE'), 'fully in once its 0.7s entrance is done');

  // Too long for the scene: squeezed so the last part still finishes by the end.
  const long = scene([part('PROVINCES', 0), part('TERRITORIES', 20000)]);
  assert.ok(shown(long.frame(3000), 'TERRITORIES'));
  assert.ok(!shown(long.frame(1000), 'TERRITORIES'));
});

test('appearTogether gives picked shapes the earliest start and leaves the rest', () => {
  const rect = { type: 'rect' as const, x: 0, y: 0, w: 10, h: 10 };
  const scene = { duration: 6000, caption: '', elements: [rect, timed(2500), rect, timed(4000)] };
  const before = elementAnimations(scene);
  const elements = appearTogether(scene, [1, 3]);
  const after = elementAnimations({ ...scene, elements });
  assert.equal(after[1].start, 2500);
  assert.equal(after[3].start, 2500);
  assert.equal(after[3].duration, before[3].duration, 'keeps its own length');
  assert.deepEqual([after[0], after[2]], [before[0], before[2]]);
  const marks = elementOrder({ ...scene, elements });
  assert.equal(marks[1].order, marks[3].order, 'same badge number');
});

test('appearTogether can use a chosen start, kept inside the scene', () => {
  const scene = { duration: 6000, caption: '', elements: [timed(500), timed(2500)] };
  const at = (start: number) => elementAnimations({ ...scene, elements: appearTogether(scene, [0, 1], start) }).map((a) => a.start);
  assert.deepEqual(at(3000), [3000, 3000]);
  assert.deepEqual(at(9000), [5700, 5700], 'each ends by the scene end');
  assert.deepEqual(at(-100), [0, 0]);
});

test('exit fades, shrinks or slides a shape away after it has come in', () => {
  const base = { entrance: 'fade' as const, start: 0, duration: 500, motion: 'none' as const, amount: 3, period: 2000 };
  const fade = { ...base, exit: 'fade' as const, exitStart: 2000, exitDuration: 1000 };
  assert.equal(motionAt(fade, 1500).leave, 0);
  assert.equal(motionAt(fade, 2500).leave, 0.5);
  assert.equal(motionAt(fade, 4000).leave, 1);
  assert.equal(motionAt(base, 9000).leave, 0, 'no exit: stays');
  const rect = (a: object) => ({ type: 'rect' as const, x: 20, y: 20, w: 100, h: 100, stroke: 'blue', fill: 'none', animation: a });
  const frames = compileTimeline({ id: 'x', name: 'x', size: [400, 400], paper: 'plain',
    scenes: [{ duration: 4000, caption: '', elements: [rect(fade)] }] });
  assert.ok(frames.frame(1000).includes('<g opacity="1"'));
  assert.ok(frames.frame(2500).includes('<g opacity="0.5"'));
  assert.ok(frames.frame(3500).includes('<g opacity="0"'));
  const shrink = compileTimeline({ id: 'x', name: 'x', size: [400, 400], paper: 'plain',
    scenes: [{ duration: 4000, caption: '', elements: [rect({ ...base, exit: 'shrink', exitStart: 2000, exitDuration: 1000 })] }] });
  assert.ok(shrink.frame(2500).includes('scale(0.5)'));
});

test('animations with an exit pass validation, bad exits do not', async () => {
  const { parseAnimation } = await import('../src/engine/animation.ts');
  const base = { entrance: 'fade', start: 0, duration: 500, motion: 'none', amount: 3, period: 2000 };
  assert.equal(parseAnimation({ ...base, exit: 'fade', exitStart: 2000, exitDuration: 500 })?.exit, 'fade');
  assert.throws(() => parseAnimation({ ...base, exit: 'explode', exitStart: 2000, exitDuration: 500 }));
  assert.throws(() => parseAnimation({ ...base, exit: 'fade', exitStart: -1, exitDuration: 500 }));
});

test('appendTimed starts a new shape right after the last one has come in', () => {
  const rect = { type: 'rect' as const, x: 0, y: 0, w: 10, h: 10 };
  const scene = { duration: 10000, caption: '', elements: [timed(3000), timed(0)] };
  const added = appendTimed(scene, rect);
  assert.equal(added.elements.length, 3);
  assert.equal(elementAnimations(added)[2].start, 3300, 'after the latest end (3000 + 300)');
  assert.equal(elementAnimations(added)[0].start, 3000, 'others unchanged');
});

test('appendTimed keeps the new shape inside the scene and starts empty scenes at 0', () => {
  const rect = { type: 'rect' as const, x: 0, y: 0, w: 10, h: 10 };
  const late = appendTimed({ duration: 5000, caption: '', elements: [timed(4900)] }, rect);
  const a = elementAnimations(late)[1];
  assert.ok(a.start + a.duration <= 5000);
  assert.equal(elementAnimations(appendTimed({ duration: 5000, caption: '', elements: [] }, rect))[0].start, 0);
});

test('appendTimed keeps a component\'s own entrance style', () => {
  const group = { type: 'group' as const, id: 'c', componentId: 'c', name: 'C', size: [10, 10] as [number, number], x: 0, y: 0, scale: 1, rotation: 0, elements: [],
    animation: { entrance: 'grow' as const, start: 0, duration: 800, motion: 'sway' as const, amount: 3, period: 2000 } };
  const added = appendTimed({ duration: 8000, caption: '', elements: [timed(1000)] }, group);
  const a = elementAnimations(added)[1];
  assert.deepEqual([a.entrance, a.start, a.duration, a.motion], ['grow', 1300, 800, 'sway']);
});

test('fitScene trims the scene to when its last shape, CC line or voice finishes, plus a pause', () => {
  const scene = { duration: 9000, caption: '', elements: [timed(1000), timed(4300)], subtitles: [{ start: 0, end: 4900, text: 'x' }] };
  assert.equal(fitScene(scene).duration, 5400, 'CC ends at 4.9s, then 0.5s');
  const leaving = { ...scene, subtitles: [], elements: [{ ...timed(1000), animation: { ...timed(1000).animation, exit: 'fade' as const, exitStart: 5000, exitDuration: 600 } }] };
  assert.equal(fitScene(leaving).duration, 6100, 'waits for the exit');
  const voiced = { ...scene, audio: { id: 'a', duration: 7230, name: 'v', source: 'upload' as const, volume: 1 } };
  assert.equal(fitScene(voiced).duration, 7800, 'never cuts the voice, rounded up');
  assert.equal(fitScene({ duration: 9000, caption: '', elements: [] }).duration, 1000, 'empty scenes keep a minimum');
});

test('a hachure fill is drawn as traced lines in its own colour', () => {
  const hatched: Project = { id:'h',name:'H',size:[400,400],paper:'plain',scenes:[{duration:1000,caption:'',elements:[
    {type:'polygon',points:[[50,50],[250,50],[250,250],[50,250]],stroke:'none',fill:'#d6454f',fillStyle:'hachure',hachureAngle:-41,hachureGap:10,
      animation:{entrance:'draw',start:0,duration:1000,motion:'none',amount:3,period:2000}}]}]};
  const t=compileTimeline(hatched);
  const lines=(svg:string)=>[...svg.matchAll(/<path d="[^"]*" stroke="#d6454f"[^>]*stroke-dashoffset="([\d.]+)"/g)].map(m=>Number(m[1]));
  assert.ok(lines(t.frame(1000)).length>0, 'hatch lines are stroke paths');
  assert.ok(lines(t.frame(1000)).every(o=>o===0), 'fully drawn at the end');
  assert.ok(lines(t.frame(0)).every(o=>o>0), 'nothing drawn at the start');
  assert.ok(!t.frame(1000).includes('fill="#d6454f"'), 'not a solid block');
});

test('hidden only affects editing: the video still draws the shape', () => {
  const p: Project = { id:'v',name:'V',size:[100,100],paper:'plain',scenes:[{duration:1000,caption:'',elements:[{type:'rect',x:10,y:10,w:20,h:20,stroke:'#123456',hidden:true}]}]};
  assert.ok(compileTimeline(p).frame(1000).includes('#123456'));
});

test('shiftTiming moves picked shapes later or earlier together, keeping their gaps', () => {
  const a = (start: number) => ({ entrance: 'draw' as const, start, duration: 1000, motion: 'none' as const, amount: 3, period: 2000 });
  const scene = { caption: '', duration: 20000, elements: [
    { type: 'rect' as const, x: 0, y: 0, w: 10, h: 10, animation: a(1000) },
    { type: 'rect' as const, x: 0, y: 0, w: 10, h: 10, animation: { ...a(3000), exit: 'fade' as const, exitStart: 6000, exitDuration: 500 } },
    { type: 'rect' as const, x: 0, y: 0, w: 10, h: 10, animation: a(500) },
  ] };
  const later = shiftTiming(scene, [0, 1], 5000);
  assert.deepEqual(later.map((e) => e.animation?.start), [6000, 8000, 500], 'only the picked ones move');
  assert.equal(later[1].animation?.exitStart, 11000, 'their exits move with them');

  const earlier = shiftTiming(scene, [0, 1], -2000);
  assert.deepEqual(earlier.map((e) => e.animation?.start), [0, 2000, 500], 'stops at the scene start, gap kept');
});

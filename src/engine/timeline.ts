import rough from 'roughjs';
import { svgPathProperties } from 'svg-path-properties';
import type { Options } from 'roughjs/bin/core.js';
import type { RoughGenerator } from 'roughjs/bin/generator.js';
import type { ElementAnimation, FigureEl, Morph, MorphShape, PenName, Project, Scene, SceneElement, ShapeElement } from './types.ts';
import { bounds } from './geometry.ts';
import type { Bounds } from './geometry.ts';
import { resolveColor } from './palette.ts';
import { animationTiming } from './timing.ts';
import { cueAt } from './subtitles.ts';
import { captionSvg } from './caption.ts';
import { fillOptions } from './hatch.ts';
import { inkStroke, Pen, penOptions } from './ink.ts';
import { elementEnd, offsetElement } from './animation.ts';
import { cameraAt, cameraTransform } from './camera.ts';
import { canMorph, morphOutline } from './outline.ts';
import { figureSkeleton } from './figure.ts';
import { outOfView, shotCut, shotView, viewInside } from './view.ts';
import type { View } from './view.ts';

const PAPER = '#f8f5ea';
// Paper around a zoomed page on screen, where the window can be any shape, reaches this many pages out.
const SURROUND_PAGES = 10;
const CANVAS_FILTER = 'canvas-only';
export const DEFAULT_ANIMATION: ElementAnimation = { entrance:'draw',start:0,duration:1000,motion:'none',amount:3,period:2400 };
const clamp = (n: number) => Math.max(0,Math.min(1,n));
const xml = (value: string | number) => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
const steps = (s: Scene) => s.elements.reduce((n,e)=>n+(e.type==='group'?e.elements.length:1),0);

export function sceneDuration(s: Scene): number {
  if (s.duration !== undefined) { return s.duration; }
  const count=steps(s);
  const t=animationTiming(undefined,count);
  return Math.max(1000,count*(t.draw+t.pause)+(s.hold??1800));
}

export function motionAt(a: ElementAnimation, time: number) {
  const progress=a.entrance==='none' ? (time>=a.start?1:0) : clamp((time-a.start)/a.duration);
  const phase=Math.max(0,time-a.start-a.duration)/a.period*Math.PI*2;
  // leave: 0 while shown, rising to 1 as the exit plays out.
  const leave=a.exit&&a.exit!=='none'?clamp((time-(a.exitStart??Infinity))/Math.max(1,a.exitDuration??1)):0;
  return { progress, leave, rotation:a.motion==='sway'?Math.sin(phase)*a.amount:a.motion==='spin'?phase/(Math.PI*2)*360:0,
    scale:a.motion==='pulse'?1+Math.sin(phase)*a.amount/100:1 };
}

// Pop: quick scale-up that overshoots ~10% and settles (ease-out-back).
const POP_OVERSHOOT = 1.70158;
function popScale(p: number): number {
  const k=p-1;
  return 1+(POP_OVERSHOOT+1)*k*k*k+POP_OVERSHOOT*k*k;
}

// Emphasis: a short, deterministic attention grab that fades out by its end.
const SHAKE_PX = 8;
const SHAKE_CYCLE_MS = 120;
const WIGGLE_DEG = 7;
const WIGGLE_CYCLE_MS = 200;
const JUMP_PX = 24;
const JUMP_HOPS = 2;
const ZOOM_GROWTH = 0.18;
function emphasisTransform(a: ElementAnimation, time: number, cx: number, cy: number): string {
  const e=a.emphasis;
  if(!e||time<=e.start||time>=e.start+e.duration){return '';}
  const local=time-e.start;
  const u=local/e.duration;
  const fade=1-u;
  switch(e.kind){
    case 'shake':return ` translate(${Math.sin(local/SHAKE_CYCLE_MS*Math.PI*2)*SHAKE_PX*fade} 0)`;
    case 'wiggle':return ` translate(${cx} ${cy}) rotate(${Math.sin(local/WIGGLE_CYCLE_MS*Math.PI*2)*WIGGLE_DEG*fade}) translate(${-cx} ${-cy})`;
    case 'jump':return ` translate(0 ${-Math.abs(Math.sin(u*Math.PI*JUMP_HOPS))*JUMP_PX*fade})`;
    case 'zoom':return ` translate(${cx} ${cy}) scale(${1+Math.sin(u*Math.PI)*ZOOM_GROWTH}) translate(${-cx} ${-cy})`;
  }
}

// Move: ease in and out between where it's drawn and there + by.
function moveTransform(a: ElementAnimation, time: number): string {
  const m=a.move;
  if(!m||time<=m.start){return '';}
  const u=clamp((time-m.start)/m.duration);
  const k=easeInOut(u);
  return `translate(${m.by[0]*k} ${m.by[1]*k}) `;
}

const isSeeThrough = (opacity: number) => opacity>0&&opacity<1;

// Unseen box that stretches a see-through layer to its shape's bounds. Thin text or a
// slim figure can end well short of them, too far out for resvg (see view.ts).
function layerBox(e: SceneElement): string {
  const b=bounds(e);
  return `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill-opacity="0"/>`;
}

// Paper everywhere in `outer` but on the page.
function paperAround([w,h]: [number, number], outer: Bounds): string {
  return `<path fill="${PAPER}" fill-rule="evenodd" d="M 0 0 H ${w} V ${h} H 0 Z M ${outer.x} ${outer.y} H ${outer.x+outer.w} V ${outer.y+outer.h} H ${outer.x} Z"/>`;
}

type Painter = (progress: number, time: number, erasing?: boolean) => string;

function shapePainter(e: ShapeElement, seed: number): Painter {
  if(e.type==='text') {
    const text=`<text x="${e.x}" y="${e.y}" font-size="${e.size??32}" font-weight="${e.weight??400}" fill="${xml(resolveColor(e.color,'#222'))}">${xml(e.text)}</text>`;
    return p=>`<g opacity="${p}">${text}${isSeeThrough(p)?layerBox(e):''}</g>`;
  }
  const g=(rough as unknown as {generator:()=>RoughGenerator}).generator();
  const opts: Options={seed,stroke:resolveColor(e.stroke,'#222'),fill:resolveColor(e.fill),...fillOptions(e),strokeWidth:e.width??3,roughness:e.rough??1.2,...penOptions(e.pen)};
  let drawings;
  switch(e.type){
    case 'rect':drawings=[g.rectangle(e.x,e.y,e.w,e.h,opts)];break;
    case 'ellipse':drawings=[g.ellipse(e.cx,e.cy,e.w,e.h,opts)];break;
    case 'polygon':drawings=[g.polygon(e.points,opts)];break;
    case 'path':drawings=[g.linearPath(e.points,opts)];break;
    case 'line':drawings=[g.line(e.x1,e.y1,e.x2,e.y2,opts)];break;
    case 'arrow':{
      const [x1,y1]=e.from;const [x2,y2]=e.to;const angle=Math.atan2(y2-y1,x2-x1);
      drawings=[g.line(x1,y1,x2,y2,opts),...[angle+Math.PI-Math.PI/7,angle+Math.PI+Math.PI/7].map(a=>g.line(x2,y2,x2+22*Math.cos(a),y2+22*Math.sin(a),opts))];break;
    }
  }
  return outlinePaths(g,drawings,e.pen,seed);
}

// Rough drawings as SVG paths: lines trace in with the dash offset, fills fade in late.
function tracedPaths(g: RoughGenerator, drawings: ReturnType<RoughGenerator['line']>[]): Painter {
  const paths=drawings.flatMap(d=>g.toPaths(d)).map(p=>({...p,length:Math.max(1,new svgPathProperties(p.d).getTotalLength())}));
  return progress=>paths.map(p=>`<path d="${p.d}" stroke="${xml(p.stroke)}" stroke-width="${p.strokeWidth}" fill="${xml(p.fill??'none')}" ${p.fill&&p.fill!=='none'
    ?`fill-opacity="${clamp((progress-0.4)/0.6)}"`
    :`stroke-dasharray="${p.length}" stroke-dashoffset="${p.length*(1-progress)}"`}/>`).join('');
}

function outlinePaths(g: RoughGenerator, drawings: ReturnType<RoughGenerator['line']>[], pen: PenName | undefined, seed: number): Painter {
  return pen===Pen.Ink?inkPaths(g,drawings,seed):tracedPaths(g,drawings);
}

// Ink: rough.js still draws the fill; its line becomes a brush stroke that grows.
function inkPaths(g: RoughGenerator, drawings: ReturnType<RoughGenerator['line']>[], seed: number): Painter {
  const parts=drawings.flatMap((d,i)=>{
    const fill=tracedPaths(g,[{...d,sets:d.sets.filter(s=>s.type!=='path')}]);
    const lines=g.toPaths({...d,sets:d.sets.filter(s=>s.type==='path')}).map(p=>({color:xml(p.stroke),ink:inkStroke(p.d,p.strokeWidth,seed+i)}));
    return [{fill,lines}];
  });
  return (progress,time)=>parts.map(({fill,lines})=>fill(progress,time)+lines.map(({color,ink})=>`<path d="${ink(progress)}" fill="${color}"/>`).join('')).join('');
}

// Morph: the shape until the window, then its outline eased into the target's
// (re-drawn by rough with the same seed each frame), then the target.
function morphPainter(e: ShapeElement, m: Morph, seed: number): Painter {
  const before=shapePainter(e,seed);
  const after=shapePainter(m.to as ShapeElement,seed);
  const g=(rough as unknown as {generator:()=>RoughGenerator}).generator();
  return (progress,time,erasing)=>{
    if(time<=m.start){return before(progress,time,erasing);}
    if(time>=m.start+m.duration){return after(progress,time,erasing);}
    const u=easeInOut((time-m.start)/m.duration);
    const look: MorphShape=u<0.5?(e as MorphShape):m.to;
    const opts: Options={seed,stroke:resolveColor(look.stroke,'#222'),fill:resolveColor(look.fill),...fillOptions(look),strokeWidth:look.width??3,roughness:look.rough??1.2,...penOptions(look.pen)};
    const {points,closed}=morphOutline(e,m.to,u);
    return outlinePaths(g,[closed?g.polygon(points,opts):g.linearPath(points,opts)],look.pen,seed)(progress,time);
  };
}

// Stick figure: its skeleton at this moment, re-drawn by rough with the same seed.
function figurePainter(f: FigureEl, seed: number): Painter {
  const g=(rough as unknown as {generator:()=>RoughGenerator}).generator();
  const opts: Options={seed,stroke:resolveColor(f.stroke,'#222'),strokeWidth:f.width??3,roughness:f.rough??1.2};
  return (progress,time)=>{
    const s=figureSkeleton(f,time);
    const parts=[g.ellipse(s.head.cx,s.head.cy,s.head.r*2,s.head.r*2,opts),...[s.torso,...s.limbs].map(points=>g.linearPath(points,opts))];
    return tracedPaths(g,parts)(progress,time);
  };
}

const easeInOut=(u: number)=>u<0.5?4*u*u*u:1-Math.pow(-2*u+2,3)/2;

// Whether a drawing, or the shape it morphs into, can't reach the view. Groups leave it to their parts.
function isHidden(e: SceneElement, view: View | undefined, morph?: Morph): boolean {
  if(!view||e.type==='group'){return false;}
  return outOfView(view,bounds(e))&&(!morph||outOfView(view,bounds(morph.to as ShapeElement)));
}

// Without a view (the page on screen, any window shape) everything is drawn.
type ElementPainter = (time: number, view?: View) => string;

function elementPainter(e: SceneElement, seed: number, animation: ElementAnimation, sceneMs = Infinity): ElementPainter {
  let paint:(progress:number,time:number,erasing:boolean,view?:View)=>string;
  if(e.type==='group') {
    const children=e.elements.map((child,i)=>({child,paint:shapePainter(child,seed+i+1),animated:child.animation?elementPainter(child,seed+i+1,child.animation):null}));
    // Parts with their own timing keep it (e.g. lined up with CC lines), squeezed only
    // when they would run past the end of the scene.
    const span=Math.max(0,...e.elements.map(c=>c.animation?c.animation.start+c.animation.duration:0));
    const room=Math.max(1,sceneMs-animation.start);
    const squeeze=span>room?span/room:1;
    // While erasing, every part un-draws (last part first), even parts with their own timing.
    const place=`translate(${e.x} ${e.y}) rotate(${e.rotation}) scale(${e.scale})`;
    paint=(p,time,erasing,view)=>{
      const inside=view&&viewInside(view,place);
      return `<g transform="${place}">${children.map(({child,paint,animated},i)=>{
        if(animated&&!erasing){return animated((time-animation.start)*squeeze,inside);}
        return isHidden(child,inside)?'':paint(erasing||animation.entrance==='draw'?clamp(p*children.length-i):1,0);
      }).join('')}</g>`;
    };
  } else if(e.type==='figure') {paint=figurePainter(e,seed);}
  else {paint=animation.morph&&canMorph(e)?morphPainter(e,animation.morph,seed):shapePainter(e,seed);}
  const b=bounds(e);const cx=b.x+b.w/2;const cy=b.y+b.h/2;
  return (time,view)=>{
    const {progress:p,leave,rotation,scale}=motionAt(animation,time);
    let transform=`${moveTransform(animation,time)}translate(${cx} ${cy}) rotate(${rotation}) scale(${scale}) translate(${-cx} ${-cy})`;
    if(animation.entrance==='grow'){transform+=` translate(${cx} ${b.y+b.h}) scale(${Math.max(0.001,p)}) translate(${-cx} ${-b.y-b.h})`;}
    if(animation.entrance==='pop'){transform+=` translate(${cx} ${cy}) scale(${Math.max(0.001,popScale(p))}) translate(${-cx} ${-cy})`;}
    if(animation.entrance==='slide'){transform+=` translate(0 ${(1-p)*60})`;}
    transform+=emphasisTransform(animation,time,cx,cy);
    if(animation.exit==='shrink'){transform+=` translate(${cx} ${cy}) scale(${Math.max(0.001,1-leave)}) translate(${-cx} ${-cy})`;}
    if(animation.exit==='slide'){transform+=` translate(0 ${leave*60})`;}
    const shown=animation.entrance==='fade'||animation.entrance==='slide'?p:p===0?0:1;
    const opacity=animation.exit==='fade'||animation.exit==='slide'?shown*(1-leave):animation.exit==='shrink'&&leave>=1?0:shown;
    const inside=view&&viewInside(view,transform);
    if(opacity===0||isHidden(e,inside,animation.morph)){return `<g opacity="${opacity}"></g>`;}
    // Erase runs the drawing backwards: lines un-trace, fills and text fade.
    const erasing=animation.exit==='erase'&&leave>0;
    const draw=erasing?1-leave:animation.entrance==='draw'?p:1;
    const drawing=paint(draw,time,erasing,inside);
    if(!view||!isSeeThrough(opacity)){return `<g opacity="${opacity}" transform="${transform}">${drawing}</g>`;}
    // A fading group is cut to the canvas, so its own fading parts stay within resvg's reach.
    if(e.type==='group'){return `<g opacity="${opacity}" filter="url(#${CANVAS_FILTER})"><g transform="${transform}">${drawing}</g></g>`;}
    return `<g opacity="${opacity}" transform="${transform}">${drawing}${layerBox(e)}</g>`;
  };
}

// Scenes with CC lines show the spoken line in the caption's place instead of the caption.
function usesCc(s: Scene,p: Project): boolean {
  return p.cc!==false&&(s.subtitles?.length??0)>0;
}

function subtitle(s: Scene,time: number,p: Project): string {
  const cue=cueAt(s.subtitles??[],time);
  return cue?captionSvg(cue.text,p.size,p.captionStyle):'';
}

function caption(s: Scene,p: Project): string {
  return s.caption?captionSvg(s.caption,p.size,p.captionStyle):'';
}

// Entrance of elements that have no explicit animation: staggered in array order.
function fallbackAnimations(s: Scene, duration: number): ElementAnimation[] {
  const t=animationTiming(duration,steps(s));let cursor=0;
  return s.elements.map(e=>{
    const count=e.type==='group'?e.elements.length:1;
    const a={...DEFAULT_ANIMATION,start:cursor,duration:Math.max(1,(t.draw+t.pause)*count-t.pause)};
    cursor+=(t.draw+t.pause)*count;
    return a;
  });
}

// Effective entrance of each element: its own animation, or the stagger.
export function elementAnimations(s: Scene): ElementAnimation[] {
  const fallback=fallbackAnimations(s,sceneDuration(s));
  return s.elements.map((e,i)=>e.animation??fallback[i]);
}

const RETIME_STEP_MS = 100;

// Move one element's entrance to startMs (snapped, kept inside the scene).
// Other elements keep their timing: the stagger ignores explicit animations.
export function retime(s: Scene, index: number, startMs: number): SceneElement[] {
  const a=elementAnimations(s)[index];
  const latest=Math.max(0,sceneDuration(s)-a.duration);
  const start=Math.max(0,Math.min(latest,Math.round(startMs/RETIME_STEP_MS)*RETIME_STEP_MS));
  return s.elements.map((e,i)=>i===index?{...e,animation:{...a,start}}:e);
}

// Picked elements all start together: at `startMs`, or the earliest of them.
// Each keeps its entrance and length and still ends inside the scene.
export function appearTogether(s: Scene, indexes: number[], startMs?: number): SceneElement[] {
  const anims=elementAnimations(s);const length=sceneDuration(s);
  const start=startMs??Math.min(...indexes.map(i=>anims[i].start));
  return s.elements.map((e,i)=>indexes.includes(i)?{...e,animation:{...anims[i],start:Math.max(0,Math.min(length-anims[i].duration,start))}}:e);
}

// Move picked shapes later (+) or earlier (-) by deltaMs, together, so their gaps stay.
// Earlier stops when the first one reaches the scene start. Exits and emphasis move with them.
export function shiftTiming(s: Scene, indexes: number[], deltaMs: number): SceneElement[] {
  const anims=elementAnimations(s);
  const delta=Math.max(deltaMs,-Math.min(...indexes.map(i=>anims[i].start)));
  return s.elements.map((e,i)=>{
    if(!indexes.includes(i)){return e;}
    const a=anims[i];
    return offsetElement(e,a,delta);
  });
}

// Add an element that comes in right after the latest one has finished, kept
// inside the scene. Its own entrance style (e.g. a component's) is kept.
export function appendTimed(s: Scene, element: SceneElement): Scene {
  const after=Math.max(0,...elementAnimations(s).map(a=>a.start+a.duration));
  const base=element.animation??DEFAULT_ANIMATION;
  const length=sceneDuration({...s,elements:[...s.elements,element]});
  const start=Math.max(0,Math.min(length-base.duration,after));
  return {...s,elements:[...s.elements,{...element,animation:{...base,start}}]};
}

const FIT_PAUSE_MS=500;
const FIT_STEP_MS=100;
const MIN_SCENE_MS=1000;

// Scene length that ends a short pause after the last shape (entrance, emphasis or exit),
// CC line, custom sound or voice clip finishes.
export function fitScene(s: Scene): Scene {
  const shapes=elementAnimations(s).map((a,i)=>elementEnd(s.elements[i],a));
  const end=Math.max(0,...shapes,...(s.subtitles??[]).map(c=>c.end),...(s.sounds??[]).map(c=>c.start+c.duration),s.audio?.duration??0);
  return {...s,duration:Math.max(MIN_SCENE_MS,Math.ceil((end+FIT_PAUSE_MS)/FIT_STEP_MS)*FIT_STEP_MS)};
}

export interface OrderMark { order: number; startMs: number }

// Rank of each element by entrance time (1 = first). Same start time, same rank.
export function elementOrder(s: Scene): OrderMark[] {
  const starts=elementAnimations(s).map(a=>a.start);
  const distinct=[...new Set(starts)].sort((a,b)=>a-b);
  return starts.map(startMs=>({order:distinct.indexOf(startMs)+1,startMs}));
}

// Sequence of element indexes in the order they appear (ties keep array order).
function appearanceSequence(s: Scene): number[] {
  const marks=elementOrder(s);
  return s.elements.map((_,i)=>i).sort((a,b)=>marks[a].order-marks[b].order||a-b);
}

// Drag-and-drop reorder: the moved shape takes the start time of the slot it
// lands in; shapes in between shift one slot. Array order is unchanged.
//   appearance: [B@0.5s, A@1s, C@2s]  move C to 0  ->  C@0.5s, B@1s, A@2s
export function moveInOrder(s: Scene, from: number, to: number): SceneElement[] {
  if(from===to){return s.elements;}
  const marks=elementOrder(s);
  const fallback=fallbackAnimations(s,sceneDuration(s));
  const sequence=appearanceSequence(s);
  const slots=sequence.map(i=>marks[i].startMs);
  const next=[...sequence];
  next.splice(to,0,next.splice(from,1)[0]);

  const elements=[...s.elements];
  next.forEach((index,position)=>{
    const element=s.elements[index];
    if(marks[index].startMs===slots[position]){return;}
    elements[index]={...element,animation:{...(element.animation??fallback[index]),start:slots[position]}};
  });
  return elements;
}

// Text drawn over the drawing: caption or CC line, or nothing (thumbnails).
export const FrameText = { Caption: 'caption', None: 'none' } as const;
export type FrameText = typeof FrameText[keyof typeof FrameText];

export function compileTimeline(project: Project) {
  let start=0;
  const scenes=project.scenes.map((s,index)=>{
    const duration=sceneDuration(s);const offset=start;start+=duration;
    const fallback=fallbackAnimations(s,duration);
    const painters=s.elements.map((e,i)=>elementPainter(e,1+index*10000+i*300,e.animation??fallback[i],duration));
    return {scene:s,index,offset,duration,painters};
  });
  const locate=(time:number)=>{
    const entry=scenes.find(s=>time<s.offset+s.duration)??scenes[scenes.length-1];
    return {...entry,time:Math.max(0,Math.min(entry.duration,time-entry.offset))};
  };
  const frame=(time:number,width?:number,height?:number,text:FrameText=FrameText.Caption)=>{
    const current=locate(time);const chain=[current];
    for(let i=current.index-1;i>=0&&chain[0].scene.inherit;i--){chain.unshift({...scenes[i],time:scenes[i].duration});}
    let grid='';
    if(project.paper!=='plain'){
      for(let x=0;x<=project.size[0];x+=40){grid+=`<path d="M ${x} 0 V ${project.size[1]}"/>`;}
      for(let y=0;y<=project.size[1];y+=40){grid+=`<path d="M 0 ${y} H ${project.size[0]}"/>`;}
    }
    // The camera moves paper and drawings; the caption stays put.
    // Paper covers what a zoom pushes past the page, so it doesn't spill into the letterbox.
    // Not a clip-path: resvg aborts on shapes fading inside a clipped layer wider than the canvas.
    // The filter changes no pixels; it only cuts a layer to the canvas.
    const [w,h]=project.size;
    const shot=cameraAt(current.scene.camera,current.time,project.size);
    const camera=cameraTransform(shot,project.size);
    const view=width&&height?shotView(shot,project.size,width,height):undefined;
    const cut=width&&height?shotCut(shot,project.size,width,height):undefined;
    // Only as big as the canvas: in a thumbnail a wider cover would stretch the layers around it.
    const outer=width&&height?shotCut(cameraAt(undefined,0,project.size),project.size,width,height)
      :{x:-w*SURROUND_PAGES,y:-h*SURROUND_PAGES,w:w*(SURROUND_PAGES*2+1),h:h*(SURROUND_PAGES*2+1)};
    const surround=current.scene.camera?.length?paperAround(project.size,outer):'';
    const filter=cut?`<filter id="${CANVAS_FILTER}" filterUnits="userSpaceOnUse" x="${cut.x}" y="${cut.y}" width="${cut.w}" height="${cut.h}" color-interpolation-filters="sRGB"><feOffset/></filter>`:'';
    const cutZoom=filter&&current.scene.camera?.length?` filter="url(#${CANVAS_FILTER})"`:'';
    const body=`<rect width="100%" height="100%" fill="${PAPER}"/>${filter}<g transform="${camera}"${cutZoom}><g stroke="#ebe6d4" stroke-width="1">${grid}</g>${chain.map(s=>s.painters.map(p=>p(s.time,view)).join('')).join('')}</g>${surround}${text===FrameText.None?'':usesCc(current.scene,project)?subtitle(current.scene,current.time,project):caption(current.scene,project)}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width??w}" height="${height??h}" viewBox="0 0 ${project.size.join(' ')}" preserveAspectRatio="xMidYMid meet"><g font-family="Gaegu, cursive" fill="#222">${body}</g></svg>`;
  };
  return {duration:start,scenes,locate,frame};
}

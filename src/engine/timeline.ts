import rough from 'roughjs';
import { svgPathProperties } from 'svg-path-properties';
import type { Options } from 'roughjs/bin/core.js';
import type { RoughGenerator } from 'roughjs/bin/generator.js';
import type { ElementAnimation, Project, Scene, SceneElement, ShapeElement } from './types.ts';
import { bounds } from './geometry.ts';
import { resolveColor } from './palette.ts';
import { animationTiming } from './timing.ts';
import { cueAt } from './subtitles.ts';

const PAPER = '#f8f5ea';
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
  return { progress, rotation:a.motion==='sway'?Math.sin(phase)*a.amount:a.motion==='spin'?phase/(Math.PI*2)*360:0,
    scale:a.motion==='pulse'?1+Math.sin(phase)*a.amount/100:1 };
}

type Painter = (progress: number, time: number) => string;

function shapePainter(e: ShapeElement, seed: number): Painter {
  if(e.type==='text') {
    const text=`<text x="${e.x}" y="${e.y}" font-size="${e.size??32}" font-weight="${e.weight??400}" fill="${xml(resolveColor(e.color,'#222'))}">${xml(e.text)}</text>`;
    return p=>`<g opacity="${p}">${text}</g>`;
  }
  const g=(rough as unknown as {generator:()=>RoughGenerator}).generator();
  const opts: Options={seed,stroke:resolveColor(e.stroke,'#222'),fill:resolveColor(e.fill),fillStyle:'solid',strokeWidth:e.width??3,roughness:e.rough??1.2};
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
  const paths=drawings.flatMap(d=>g.toPaths(d)).map(p=>({...p,length:Math.max(1,new svgPathProperties(p.d).getTotalLength())}));
  return progress=>paths.map(p=>`<path d="${p.d}" stroke="${xml(p.stroke)}" stroke-width="${p.strokeWidth}" fill="${xml(p.fill??'none')}" ${p.fill&&p.fill!=='none'
    ?`opacity="${clamp((progress-0.4)/0.6)}"`
    :`stroke-dasharray="${p.length}" stroke-dashoffset="${p.length*(1-progress)}"`}/>`).join('');
}

function elementPainter(e: SceneElement, seed: number, animation: ElementAnimation): (time:number)=>string {
  let paint:Painter;
  if(e.type==='group') {
    const children=e.elements.map((child,i)=>({child,paint:shapePainter(child,seed+i+1),animated:child.animation?elementPainter(child,seed+i+1,child.animation):null}));
    // Parts with their own timing play inside the copy's entrance, squeezed if they run longer.
    const span=Math.max(0,...e.elements.map(c=>c.animation?c.animation.start+c.animation.duration:0));
    const squeeze=span>animation.duration?span/animation.duration:1;
    paint=(p,time)=>`<g transform="translate(${e.x} ${e.y}) rotate(${e.rotation}) scale(${e.scale})">${children.map(({paint,animated},i)=>animated?animated((time-animation.start)*squeeze):paint(animation.entrance==='draw'?clamp(p*children.length-i):1,0)).join('')}</g>`;
  } else {paint=shapePainter(e,seed);}
  const b=bounds(e);const cx=b.x+b.w/2;const cy=b.y+b.h/2;
  return time=>{
    const {progress:p,rotation,scale}=motionAt(animation,time);
    let transform=`translate(${cx} ${cy}) rotate(${rotation}) scale(${scale}) translate(${-cx} ${-cy})`;
    if(animation.entrance==='grow'){transform+=` translate(${cx} ${b.y+b.h}) scale(${Math.max(0.001,p)}) translate(${-cx} ${-b.y-b.h})`;}
    if(animation.entrance==='slide'){transform+=` translate(0 ${(1-p)*60})`;}
    const opacity=animation.entrance==='fade'||animation.entrance==='slide'?p:p===0?0:1;
    const draw=animation.entrance==='draw'?p:1;
    return `<g opacity="${opacity}" transform="${transform}">${paint(draw,time)}</g>`;
  };
}

function wrap(text: string, width: number): string[] {
  const lines:string[]=[];let line='';
  for(const word of text.split(' ')){
    if(line&&(line+' '+word).length>width){lines.push(line);line=word;}else{line=line?line+' '+word:word;}
  }
  if(line){lines.push(line);}
  return lines;
}

// Top edge of the caption box, or the page bottom margin when there is none.
function captionTop(s: Scene,p: Project): number {
  return s.caption?p.size[1]-40-(wrap(s.caption,36).length*38+24):p.size[1]-40;
}

// Closed caption of the spoken line: dark box just above the scene caption.
function subtitle(s: Scene,time: number,p: Project): string {
  const cue=p.cc===false?undefined:cueAt(s.subtitles??[],time);
  if(!cue){return '';}
  const lines=wrap(cue.text,32);const h=lines.length*34+18;const y=captionTop(s,p)-12-h;
  return `<g><rect x="40" y="${y}" width="${p.size[0]-80}" height="${h}" rx="12" fill="#222" fill-opacity=".8"/>${lines.map((l,i)=>`<text x="${p.size[0]/2}" y="${y+4+34*(i+1)}" text-anchor="middle" font-size="28" font-weight="700" fill="#fff">${xml(l)}</text>`).join('')}</g>`;
}

function caption(s: Scene,p: Project): string {
  if(!s.caption){return '';}
  const lines=wrap(s.caption,36);
  const h=lines.length*38+24;const y=p.size[1]-40-h;
  return `<g><rect x="16" y="${y}" width="${p.size[0]-32}" height="${h}" rx="14" fill="${PAPER}" fill-opacity=".94" stroke="#d8d2bd"/>${lines.map((l,i)=>`<text x="${p.size[0]/2}" y="${y+6+38*(i+1)}" text-anchor="middle" font-size="30" font-weight="700">${xml(l)}</text>`).join('')}</g>`;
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

export function compileTimeline(project: Project) {
  let start=0;
  const scenes=project.scenes.map((s,index)=>{
    const duration=sceneDuration(s);const offset=start;start+=duration;
    const fallback=fallbackAnimations(s,duration);
    const painters=s.elements.map((e,i)=>elementPainter(e,1+index*10000+i*300,e.animation??fallback[i]));
    return {scene:s,index,offset,duration,painters};
  });
  const locate=(time:number)=>{
    const entry=scenes.find(s=>time<s.offset+s.duration)??scenes[scenes.length-1];
    return {...entry,time:Math.max(0,Math.min(entry.duration,time-entry.offset))};
  };
  const frame=(time:number,width=project.size[0],height=project.size[1])=>{
    const current=locate(time);const chain=[current];
    for(let i=current.index-1;i>=0&&chain[0].scene.inherit;i--){chain.unshift({...scenes[i],time:scenes[i].duration});}
    let grid='';
    if(project.paper!=='plain'){
      for(let x=0;x<=project.size[0];x+=40){grid+=`<path d="M ${x} 0 V ${project.size[1]}"/>`;}
      for(let y=0;y<=project.size[1];y+=40){grid+=`<path d="M 0 ${y} H ${project.size[0]}"/>`;}
    }
    const body=`<rect width="100%" height="100%" fill="${PAPER}"/><g stroke="#ebe6d4" stroke-width="1">${grid}</g>${chain.map(s=>s.painters.map(p=>p(s.time)).join('')).join('')}${caption(current.scene,project)}${subtitle(current.scene,current.time,project)}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${project.size.join(' ')}" preserveAspectRatio="xMidYMid meet"><g font-family="Gaegu, cursive" fill="#222">${body}</g></svg>`;
  };
  return {duration:start,scenes,locate,frame};
}

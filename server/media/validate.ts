import { parseComponent } from '../../src/engine/components.ts';
import { parseAnimation } from '../../src/engine/animation.ts';
import { compileTimeline } from '../../src/engine/timeline.ts';
import { parseCues } from '../../src/engine/subtitles.ts';
import { parseCaptionStyle } from '../../src/engine/caption.ts';
import { parseCamera } from '../../src/engine/camera.ts';
import { parseFigure } from '../../src/engine/figure.ts';
import { parseSceneSounds, parseSoundEffects } from '../../src/engine/soundSettings.ts';
import type { Project, SceneElement } from '../../src/engine/types.ts';
import { UUID } from './process.ts';
import { formatLimits, videoFormat, VideoFormat } from '../../src/engine/format.ts';

export function exportProject(value:unknown):Project{
  const p=value as Project;
  if(!p||typeof p.name!=='string'||p.name.length>200||!Array.isArray(p.size)||p.size.length!==2||
    p.size.some(n=>!Number.isFinite(n)||n<1||n>4000)||!Array.isArray(p.scenes)||!p.scenes.length||p.scenes.length>60){throw new Error('Invalid project or canvas size');}
  if(p.music){
    const m=p.music;
    if(!UUID.test(m.id)||typeof m.loop!=='boolean'||!Number.isFinite(m.duration)||m.duration<=0||m.duration>600000||
      !Number.isFinite(m.volume)||m.volume<0||m.volume>1||
      [m.fadeIn,m.fadeOut].some(n=>!Number.isFinite(n)||n<0||n>60000)){
      throw new Error('Invalid background music settings');
    }
  }
  if(p.cc!==undefined&&typeof p.cc!=='boolean'){throw new Error('Closed captions setting must be on or off');}
  const limits=formatLimits(videoFormat(p.size));
  let count=0;
  const scenes=p.scenes.map(s=>{
    if(!s||typeof s.caption!=='string'||s.caption.length>2000||!Array.isArray(s.elements)||s.elements.length>200){throw new Error('Invalid scene');}
    if(s.duration!==undefined&&(!Number.isFinite(s.duration)||s.duration<1000||s.duration>180000)){throw new Error('Scene duration must be between 1 and 180 seconds');}
    if(s.hold!==undefined&&(!Number.isFinite(s.hold)||s.hold<0||s.hold>180000)){throw new Error('Invalid hold time');}
    if(s.audio&&(!UUID.test(s.audio.id)||!Number.isFinite(s.audio.volume)||s.audio.volume<0||s.audio.volume>2)){throw new Error('Invalid narration audio');}
    const elements=s.elements.map((e):SceneElement=>{
      count+=e.type==='group'?e.elements?.length??1:1;
      if(count>limits.maxParts){throw new Error(`Project exceeds ${limits.maxParts} drawing parts`);}
      if(e.type==='figure'){return parseFigure(e);}
      if(e.type!=='group'){
        return parseComponent({id:'shape',name:'Shape',size:[400,400],elements:[e]}).elements[0];
      }
      if(![e.x,e.y,e.scale,e.rotation].every(Number.isFinite)||e.scale<0.05||e.scale>20||Math.abs(e.x)>10000||Math.abs(e.y)>10000||Math.abs(e.rotation)>10000){throw new Error('Invalid component transform');}
      return {...parseComponent(e),type:'group',componentId:String(e.componentId),x:e.x,y:e.y,scale:e.scale,rotation:e.rotation,animation:parseAnimation(e.animation)};
    });
    parseSceneSounds(s.sounds);
    const camera=parseCamera(s.camera);
    return {...s,elements,...(s.subtitles===undefined?{}:{subtitles:parseCues(s.subtitles)}),...(camera?{camera}:{})};
  });
  const captionStyle=parseCaptionStyle(p.captionStyle);
  const soundEffects = parseSoundEffects(p.soundEffects);
  const project={...p,scenes,...(soundEffects ? { soundEffects } : {}),...(captionStyle?{captionStyle}:{})};
  if(compileTimeline(project).duration>limits.maxDuration){
    const minutes=limits.maxDuration/60000;
    throw new Error(videoFormat(p.size)===VideoFormat.Short?`YouTube Shorts export supports up to ${minutes} minutes`:`Long video export supports up to ${minutes} minutes`);
  }
  return project;
}

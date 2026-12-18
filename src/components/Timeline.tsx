import { Fragment, type PointerEvent } from 'react';
import type { BackgroundMusic, Cue, Scene, SoundEffects } from '../engine/types';
import { CueEdge, moveCue, resizeCue, snapToCue } from '../engine/subtitles';
import { elementAnimations, elementOrder } from '../engine/timeline';
import { shapeGlyph, shapeName } from './shapeLabel';
import { MicIcon } from './icons';
import { sceneSoundEvents, SOUND_LIBRARY } from '../engine/sounds';

const MS_PER_SECOND = 1000;
const LONG_SCENE_MS = 16000;
const LABEL_MIN_FRACTION = 0.09;
const LANE_LABEL_PX = 216;
const LANE_GUTTER_PX = 232;
// Bars snap to a CC line start within this share of the scene length.
const SNAP_FRACTION = 0.02;

export interface TimelineScene { scene: Scene; offset: number; duration: number }

interface Props {
  scenes: TimelineScene[];
  sceneIndex: number;
  time: number;
  playing: boolean;
  audioFocus: boolean;
  selected: number | null;
  music?: BackgroundMusic;
  soundEffects?: SoundEffects;
  onSoundSelect?: (index: number) => void;
  onSelect: (index: number) => void;
  onScrub: (time: number) => void;
  onRetime: (index: number, startMs: number) => void;
  onScene: (index: number) => void;
  // Missing in the component editor, which has a single scene.
  onAddScene?: () => void;
  // Opens the AI panel to write a new scene that fits the video.
  onAiScene?: () => void;
  // Off in the component editor, which has no narration.
  narration?: boolean;
  onAudio: () => void;
  onCues: (cues: Cue[]) => void;
  // Trim the scene to its content.
  onFit?: () => void;
  // Selected CC line (shows end handles) and how to select one. Missing: lines are a guide only.
  selectedCue?: number | null;
  onCueSelect?: (index: number) => void;
}

// Fraction of the element's width under the pointer, 0..1.
function fraction(e: { clientX: number }, el: Element): number {
  const r = el.getBoundingClientRect();
  return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
}

// Follow the pointer until it is released.
function track(onMove: (e: globalThis.PointerEvent) => void) {
  const up = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', up); };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', up);
}

const pct = (ms: number, total: number) => `${Math.max(0, ms) / total * 100}%`;
const secs = (ms: number) => (ms / MS_PER_SECOND).toFixed(1);

// Bottom timeline: scene strip, ruler, one lane per shape, then audio lanes.
//   [ 3.2 / 60.0s ][ 1 Intro ][ 2 Flanders ][+]
//   Scene 1 · 14s  0s    2    4    6 ...
//   🎙 Narration   [the script, to read aloud]
//   CC Captions    [line][line][line]
//   1 T Title      [draw 2.2s]
//   2 ❖ Poppy           [draw 3.0s][∿ sway.......]
export function Timeline({ scenes, sceneIndex, time, playing, audioFocus, selected, music, soundEffects, onSelect, onSoundSelect = onSelect, onScrub, onRetime, onScene, onAddScene, onAiScene, onAudio, onCues, narration = true, selectedCue = null, onCueSelect, onFit }: Props) {
  const entry = scenes[sceneIndex];
  const dur = entry.duration;
  const inScene = time >= entry.offset && time <= entry.offset + dur;
  const t = inScene ? time - entry.offset : 0;
  const total = scenes.reduce((sum, s) => sum + s.duration, 0);

  // Scrub the playhead inside this scene.
  function scrubDown(e: PointerEvent<HTMLElement>) {
    if (playing || e.button !== 0) { return; }
    const el = e.currentTarget;
    const go = (ev: { clientX: number }) => onScrub(entry.offset + fraction(ev, el) * dur);
    go(e);
    track(go);
  }

  // Drag a bar sideways to change when the shape appears.
  function barDown(index: number, start: number) {
    return (e: PointerEvent<HTMLElement>) => {
      e.stopPropagation();
      if (playing || e.button !== 0) { return; }
      onSelect(index);
      const lane = e.currentTarget.parentElement!;
      const f0 = fraction(e, lane);
      const cueList = entry.scene.subtitles ?? [];
      track((ev) => onRetime(index, snapToCue(start + (fraction(ev, lane) - f0) * dur, cueList, dur * SNAP_FRACTION)));
    };
  }

  const marks = elementOrder(entry.scene);
  const animations = elementAnimations(entry.scene);
  const sounds = sceneSoundEvents(entry.scene, soundEffects);
  const lanes = entry.scene.elements
    .map((el, i) => ({ el, i, a: animations[i], order: marks[i].order }))
    .sort((x, y) => x.order - y.order || x.i - y.i);

  const step = dur > LONG_SCENE_MS ? 4 : 2;
  const ticks: string[] = [];
  for (let k = 0; k * MS_PER_SECOND <= dur; k += step) { ticks.push(k === 0 ? '0s' : String(k)); }

  const audio = entry.scene.audio;
  const cues = entry.scene.subtitles ?? [];
  const script = entry.scene.narration?.trim() ?? '';

  // Drag a caption bar sideways to change when that line shows.
  // Drag one end of the selected line to change its From or To.
  function cueEdgeDown(index: number, edge: CueEdge) {
    return (e: PointerEvent<HTMLElement>) => {
      e.stopPropagation();
      if (playing || e.button !== 0) { return; }
      const lane = e.currentTarget.closest('.tlTrack')!;
      track((ev) => onCues(resizeCue(cues, index, edge, fraction(ev, lane) * dur, dur)));
    };
  }

  function cueDown(index: number) {
    return (e: PointerEvent<HTMLElement>) => {
      e.stopPropagation();
      if (playing || e.button !== 0) { return; }
      onCueSelect?.(index);
      const lane = e.currentTarget.parentElement!;
      const f0 = fraction(e, lane);
      const start = cues[index].start;
      track((ev) => onCues(moveCue(cues, index, start + (fraction(ev, lane) - f0) * dur, dur)));
    };
  }

  return <section className="timeline" aria-label="Timeline">
    <div className="tlTop">
      <div className="tlClock">{secs(entry.offset + t)} <span>/ {secs(total)}s</span></div>
      <div className="tlScenes">
        {scenes.map((s, i) => <button key={i} type="button" className={`tlScene ${i === sceneIndex ? 'on' : ''}`}
          style={{ flex: s.duration }} title={s.scene.title || `Scene ${i + 1}`} onClick={() => onScene(i)}>
          <b>{i + 1}</b><span>{s.scene.title || s.scene.caption}</span>{s.scene.audio && <span className="mic"><MicIcon /></span>}
        </button>)}
        {onAddScene && <button type="button" className="tlAdd" title="Add scene" onClick={onAddScene}>+</button>}
        {onAiScene && <button type="button" className="tlAdd" title="Add a scene with AI" onClick={onAiScene}>✦</button>}
      </div>
    </div>

    <div className="tlGrid tlHead">
      <div>Scene {sceneIndex + 1} · {secs(dur)}s{onFit && !playing && <button type="button" className="tlFit"
        title="Trim to 0.5s after the last shape, CC line or voice clip" onClick={onFit}>⇤ fit</button>} · drag bars to retime
        {narration && <button type="button" className="tlFit" onClick={onAudio}
          title="Open Sound to enable motion effects or change their volume">♪ Effects {soundEffects?.enabled ? soundEffects.volume > 0 ? 'on' : 'muted' : 'off'}</button>}
      </div>
      <div className="tlRuler" onPointerDown={scrubDown}>{ticks.map((k) => <span key={k}>{k}</span>)}</div>
    </div>

    <div className="tlLanes">
      {/* Narration and CC stay pinned at the top while the shape rows scroll. */}
      <div className="tlPinned">
      {/* The script is shown in the lane so it can be read aloud while the scene plays. */}
      {narration && <div className={`tlGrid tlLane ${script ? 'script' : audioFocus ? 'tall' : ''}`}>
        <button type="button" className="tlLabel" onClick={onAudio}><span className="num"><MicIcon /></span>
          <span className="name">{audio ? `Narration · ${secs(audio.duration)}s` : 'Narration'}</span></button>
        <div className="tlTrack" onPointerDown={scrubDown}>
          {script
            ? <div className={`tlScript ${audio ? 'audio' : ''} ${audioFocus ? 'loud' : ''}`} title={script}
              style={{ width: audio ? pct(Math.min(audio.duration, dur), dur) : '100%' }}
              onPointerDown={(e) => { e.stopPropagation(); onAudio(); }}>{script}</div>
            : audio
              ? <div className={`tlBar audio ${audioFocus ? 'loud' : ''}`} style={{ left: 0, width: pct(Math.min(audio.duration, dur), dur) }}
                onPointerDown={(e) => { e.stopPropagation(); onAudio(); }}>{audio.name}</div>
              : <div className="tlEmpty">No narration yet · click to write the script</div>}
        </div>
      </div>}

      {(entry.scene.sounds ?? []).filter(clip => clip.start < dur).map((clip, i) => <div className="tlGrid tlLane" key={`sound:${clip.id}:${i}`}>
        <button type="button" className="tlLabel" onClick={onAudio}><span className="num">♪</span><span className="name">{clip.name}</span></button>
        <div className="tlTrack" onPointerDown={scrubDown}>
          <button type="button" className="tlBar audio" title={`${clip.name} · ${secs(clip.start)}s`}
            style={{ left: pct(clip.start, dur), width: pct(Math.min(clip.duration, dur - clip.start), dur) }}
            onPointerDown={e => { e.stopPropagation(); onAudio(); }}>{clip.name}</button>
        </div>
      </div>)}

      {cues.length > 0 && <div className="tlGrid tlLane">
        <button type="button" className="tlLabel" onClick={onAudio}><span className="num">CC</span><span className="name">Captions · {cues.length} lines</span></button>
        <div className="tlTrack" onPointerDown={scrubDown}>
          {cues.map((c, i) => <div key={i} className={`tlBar cue ${selectedCue === i ? 'on' : ''}`} title={c.text}
            style={{ left: pct(c.start, dur), width: pct(c.end - c.start, dur) }} onPointerDown={cueDown(i)}>
            {selectedCue === i && <i className="cueEdge start" title="Drag to change From" onPointerDown={cueEdgeDown(i, CueEdge.Start)} />}
            {c.text}
            {selectedCue === i && <i className="cueEdge end" title="Drag to change To" onPointerDown={cueEdgeDown(i, CueEdge.End)} />}
          </div>)}
        </div>
      </div>}
      </div>

      {lanes.map(({ el, i, a, order }) => {
        const end = a.start + a.duration;
        const state = playing ? end <= t ? 'done' : a.start <= t ? 'live' : '' : selected === i ? 'on' : '';
        const looping = a.motion !== 'none';
        // Exit: a block where it leaves; the loop tail stops there.
        const exiting = a.exit && a.exit !== 'none' && a.exitStart !== undefined;
        const gone = exiting ? Math.min(dur, a.exitStart!) : dur;
        const effects = sounds.filter(sound => sound.elementIndex === i);
        const names = [...new Set(effects.map(sound => SOUND_LIBRARY[sound.kind].label))].join(' · ');
        return <Fragment key={i}><div className={`tlGrid tlLane ${state}`}>
          <button type="button" className="tlLabel" onClick={() => onSelect(i)}>
            <span className="num">{order}</span><span className="glyph">{shapeGlyph(el.type)}</span><span className="name">{shapeName(el)}</span>
          </button>
          <div className="tlTrack" onPointerDown={scrubDown}>
            {looping && <div className="tlTail" style={{ left: pct(end, dur), width: pct(Math.max(0, gone - end), dur) }}>∿ {a.motion}</div>}
            {exiting && <div className="tlExit" title={`${a.exit} out`} style={{ left: pct(a.exitStart!, dur), width: pct(Math.min(a.exitDuration ?? 0, dur - a.exitStart!), dur) }}>{a.exit}</div>}
            <div className="tlBar" style={{ left: pct(a.start, dur), width: pct(a.duration, dur) }} onPointerDown={barDown(i, a.start)}>
              {a.duration / dur > LABEL_MIN_FRACTION ? `${a.entrance} ${secs(a.duration)}s` : ''}
            </div>
          </div>
        </div>
        {effects.length > 0 && <div className={`tlGrid tlLane tlSoundLane ${state}`}>
          <button type="button" className="tlLabel" onClick={() => onSoundSelect(i)} title={`Choose sound for ${shapeName(el)}`}>
            <span className="num">♪</span><span className="name">{names}</span>
          </button>
          <div className="tlTrack" onPointerDown={scrubDown}>
            {effects.map(effect => {
              const label = SOUND_LIBRARY[effect.kind].label;
              const description = `${label} · ${(effect.start / MS_PER_SECOND).toFixed(2)}s · ${effect.duration}ms · ${shapeName(el)}. Choose sound`;
              const active = playing && t >= effect.start && t < effect.start + effect.duration;
              return <button key={`${effect.start}:${effect.kind}`} type="button" className={`tlSoundMarker${active ? ' active' : ''}`} title={description} aria-label={description}
                style={{ left: pct(effect.start, dur), width: pct(effect.duration, dur), maxWidth: pct(dur - effect.start, dur) }}
                onPointerDown={e => e.stopPropagation()} onClick={() => onSoundSelect(i)}>
                <span aria-hidden="true">♪</span>{effect.duration / dur > LABEL_MIN_FRACTION && <span>{label}</span>}
              </button>;
            })}
          </div>
        </div>}
        </Fragment>;
      })}

      {music && <div className={`tlGrid tlLane ${audioFocus ? 'tall' : ''}`}>
        <button type="button" className="tlLabel" onClick={onAudio}><span className="num">♪</span><span className="name">Music · {music.name}</span></button>
        <div className="tlTrack" onPointerDown={scrubDown}>
          <div className={`tlBar music ${audioFocus ? 'loud' : ''}`} style={{ left: 0, width: '100%' }}
            onPointerDown={(e) => { e.stopPropagation(); onAudio(); }}>{music.name}</div>
        </div>
      </div>}

      {/* Where each CC line starts, to line shapes up with what is said. */}
      {cues.map((c, i) => <div key={i} className="tlGuide" title={c.text}
        style={{ left: `calc(${LANE_LABEL_PX}px + (100% - ${LANE_GUTTER_PX}px) * ${dur ? c.start / dur : 0})` }} />)}
      <div className="tlPlayhead" style={{ left: `calc(${LANE_LABEL_PX}px + (100% - ${LANE_GUTTER_PX}px) * ${dur ? t / dur : 0})` }} />
    </div>
  </section>;
}

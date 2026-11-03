import type { Cue, Scene } from '../engine/types';
import { scriptCues } from '../engine/subtitles';
import { sceneDuration } from '../engine/timeline';
import { Button, Card } from './ui';
import { Variant } from './variant';

const MS_PER_SECOND = 1000;
const NEW_LINE_MS = 2000;

interface Props {
  scene: Scene;
  cc: boolean;
  onScene: (scene: Scene) => void;
  onCc: (on: boolean) => void;
}

// Closed captions of the narration: made from the script, timed by hand.
export function SubtitlesPanel({ scene, cc, onScene, onCc }: Props) {
  const cues = scene.subtitles ?? [];
  const length = sceneDuration(scene);
  // Spread over the voice clip when there is one, else the whole scene.
  const spoken = Math.min(length, scene.audio?.duration ?? length);

  const set = (next: Cue[]) => onScene({ ...scene, subtitles: next });
  const edit = (i: number, patch: Partial<Cue>) => set(cues.map((c, j) => j === i ? { ...c, ...patch } : c));

  function fromScript() {
    if (cues.length && !window.confirm('Replace these captions with lines from the script?')) { return; }
    set(scriptCues(scene.narration ?? '', spoken));
  }

  function addLine() {
    const start = cues.length ? cues[cues.length - 1].end : 0;
    const begin = Math.min(start, Math.max(0, length - NEW_LINE_MS));
    set([...cues, { start: begin, end: Math.min(length, begin + NEW_LINE_MS), text: '' }]);
  }

  // Seconds field; keeps start before end.
  function time(i: number, key: 'start' | 'end', label: string) {
    const c = cues[i];
    return <label className="inline"><span>{label}</span>
      <input type="number" aria-label={`Line ${i + 1} ${label}`} step="0.1" min="0" max={length / MS_PER_SECOND}
        value={(c[key] / MS_PER_SECOND).toFixed(1)} onChange={(e) => {
          const ms = Math.round(e.target.valueAsNumber * MS_PER_SECOND);
          if (!Number.isFinite(ms) || ms < 0 || ms > length) { return; }
          if (key === 'start' ? ms >= c.end : ms <= c.start) { return; }
          edit(i, { [key]: ms });
        }} /></label>;
  }

  return <Card title="CC · captions of your voice">
    <label className="check"><input type="checkbox" checked={cc} onChange={(e) => onCc(e.target.checked)} />Show captions in the video, in place of the scene caption</label>
    <Button variant={cues.length ? Variant.Ghost : Variant.Primary} className="wide" disabled={!scene.narration?.trim()} onClick={fromScript}>
      ✦ Make from script</Button>
    <span className="hint">{scene.narration?.trim()
      ? `Splits the narration into short lines spread over ${(spoken / MS_PER_SECOND).toFixed(1)}s. Then fix the timing below or drag the CC bars in the timeline.`
      : 'Write the narration script above first.'}</span>

    {cues.map((c, i) => <div key={i} className="well">
      <div className="grid2">{time(i, 'start', 'From')}{time(i, 'end', 'To')}</div>
      <div className="cueRow">
        <input className="input" aria-label={`Line ${i + 1} text`} value={c.text} onChange={(e) => edit(i, { text: e.target.value })} />
        <button type="button" className="closeBtn" title="Remove line" onClick={() => set(cues.filter((_, j) => j !== i))}>✕</button>
      </div>
    </div>)}
    {cues.length > 0 && <button type="button" className="btn btn-ghost" onClick={addLine}>＋ Add line</button>}
  </Card>;
}

import { useEffect, useRef, useState } from 'react';
import type { Rhythm, Scene, VoiceLine, VoiceSetup } from '../engine/types';
import { RHYTHMS, lineKey, linesToCues, staleLines, syncLines } from '../engine/voice';
import { fitScene, sceneDuration } from '../engine/timeline';
import { cloneSentence, cloneStatus, joinClips } from '../store/media';
import { Button, Card } from './ui';
import { Variant } from './variant';
import { MicIcon } from './icons';

const MS_PER_SECOND = 1000;

interface Props {
  scene: Scene;
  sceneIndex: number;
  titles: string[];
  voice: VoiceSetup;
  onScene: (scene: Scene) => void;
  onGoScene: (index: number) => void;
  onBusy: (busy: boolean) => void;
}

// Cloned-voice narration for one scene, sentence by sentence:
//   script -> sentences (each with a rhythm) -> one clip each -> Use in scene
//   Use in scene joins the clips into the scene's narration and times its CC lines from them.
export function VoiceEditor({ scene, sceneIndex, titles, voice, onScene, onGoScene, onBusy }: Props) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [working, setWorking] = useState<number | 'join' | null>(null);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    void cloneStatus().then((s) => setAvailable(s.available)).catch(() => setAvailable(false));
    return () => { abort.current?.abort(); player.current?.pause(); };
  }, []);

  const lines = syncLines(scene.narration ?? '', scene.lines);
  const stale = new Set(staleLines(lines, voice));
  const missingRef = (r: Rhythm) => !voice.rhythms[r].refId;
  const busy = working !== null;
  const spoken = lines.reduce((sum, l) => sum + (l.clip?.duration ?? 0), 0) + voice.gap * Math.max(0, lines.length - 1);

  const setLines = (next: VoiceLine[], patch: Partial<Scene> = {}) => onScene({ ...scene, ...patch, lines: next });

  function play(id: string) {
    player.current?.pause();
    player.current = new Audio(`/api/media/audio/${id}`);
    void player.current.play();
  }

  // Generate the given sentences one after another; each result is saved as it arrives.
  async function generate(indexes: number[]) {
    const controller = new AbortController();
    abort.current = controller;
    setError(''); onBusy(true);
    let current = lines;
    try {
      for (const i of indexes) {
        const line = current[i];
        const r = voice.rhythms[line.rhythm];
        if (!r.refId) { throw new Error(`Add a reference clip for ${line.rhythm} in Voice setup first.`); }
        setWorking(i);
        const clip = await cloneSentence(line.text, r.refId, r.refText, r.speed, controller.signal);
        current = current.map((l, j) => j === i ? { ...l, clip: { id: clip.id, duration: clip.duration }, clipKey: lineKey(l, voice) } : l);
        setLines(current);
      }
    } catch (e) { setError(controller.signal.aborted ? 'Stopped. Finished sentences are kept.' : (e as Error).message); }
    finally { setWorking(null); onBusy(false); abort.current = null; }
  }

  // Join the clips into the scene narration, time the CC lines, and make room for it.
  async function applyToScene() {
    const controller = new AbortController();
    abort.current = controller;
    setError(''); setWorking('join'); onBusy(true);
    try {
      const audio = await joinClips(lines.map((l) => l.clip!.id), voice.gap, `${titles[sceneIndex]} · voice`, controller.signal);
      const next: Scene = { ...scene, lines, audio: { ...audio, volume: scene.audio?.volume ?? 1 }, subtitles: linesToCues(lines, voice.gap) };
      const fitted = fitScene(next);
      onScene({ ...next, duration: Math.max(sceneDuration(next), fitted.duration ?? 0) });
    } catch (e) { setError(controller.signal.aborted ? 'Stopped.' : (e as Error).message); }
    finally { setWorking(null); onBusy(false); abort.current = null; }
  }

  return <section className="voiceEditor" aria-label="Voice editor">
    <div className="voiceScenes">
      {titles.map((t, i) => <button key={i} type="button" className={`tlScene ${i === sceneIndex ? 'on' : ''}`} disabled={busy}
        onClick={() => onGoScene(i)}><b>{i + 1}</b><span>{t}</span></button>)}
    </div>

    {available === false && <p className="error">F5-TTS was not found. Set F5_TTS_PYTHON in .env.local to the Python that has f5-tts installed, then restart Studio.</p>}

    <Card title={<><MicIcon /> Script · scene {sceneIndex + 1}</>}>
      <textarea className="textarea" rows={3} aria-label="Narration script" value={scene.narration ?? ''} disabled={busy}
        placeholder="Write what you'll say. Each sentence gets its own rhythm."
        onChange={(e) => onScene({ ...scene, narration: e.target.value, lines: syncLines(e.target.value, scene.lines) })} />
    </Card>

    <Card title={`Sentences · ${lines.length}`} action={<span className="hint">{(spoken / MS_PER_SECOND).toFixed(1)}s spoken</span>}>
      {!lines.length && <p className="hint">Write the script above to get sentences.</p>}
      {lines.map((l, i) => <div key={i} className={`voiceLine ${working === i ? 'working' : ''}`}>
        <span className="num">{i + 1}</span>
        <select className={`select rhythmSelect ${l.rhythm}`} aria-label={`Rhythm for sentence ${i + 1}`} value={l.rhythm} disabled={busy}
          onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, rhythm: e.target.value as Rhythm } : x))}>
          {RHYTHMS.map((r) => <option key={r.id} value={r.id}>{r.label}{missingRef(r.id) ? ' · no clip yet' : ''}</option>)}
        </select>
        <span className="voiceText">{l.text}</span>
        <span className={stale.has(i) ? 'hint' : 'ok'}>{working === i ? 'Speaking…' : stale.has(i) ? (l.clip ? 'changed' : 'no voice') : `${(l.clip!.duration / MS_PER_SECOND).toFixed(1)}s`}</span>
        <button type="button" className="roundBtn" title="Listen" disabled={!l.clip} onClick={() => play(l.clip!.id)}>▶</button>
        <button type="button" className="roundBtn" title="Make this sentence again" disabled={busy || !available} onClick={() => void generate([i])}>↻</button>
      </div>)}
      <div className="btnRow">
        <Button variant={Variant.Primary} disabled={busy || !available || !stale.size} onClick={() => void generate([...stale])}>
          ✦ Make voice for {stale.size} sentence{stale.size === 1 ? '' : 's'}</Button>
        <Button variant={Variant.Success} disabled={busy || !lines.length || stale.size > 0} onClick={() => void applyToScene()}>✓ Use in scene</Button>
      </div>
      {busy && <Button variant={Variant.Text} onClick={() => abort.current?.abort()}>Stop</Button>}
      <span className="hint">Use in scene joins the sentences into this scene's narration and times its CC lines from them. The scene grows if the voice is longer.</span>
      <div className="error" role="status">{error}</div>
    </Card>
  </section>;
}

import { useEffect, useRef, useState } from 'react';
import type { SceneSound } from '../engine/types';
import { uploadAudio } from '../store/media';
import { Card } from './ui';

interface Props {
  sounds?: SceneSound[];
  sceneMs: number;
  onChange: (sounds: SceneSound[]) => void;
  onBusy: (busy: boolean) => void;
}

export function SceneSoundsPanel({ sounds = [], sceneMs, onChange, onBusy }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  const callback = useRef(onBusy);
  const alive = useRef(true);
  const players = useRef(new Map<number, HTMLAudioElement>());
  useEffect(() => {
    sounds.forEach((clip, i) => { const audio = players.current.get(i); if (audio) { audio.volume = clip.volume; } });
  }, [sounds]);
  useEffect(() => { callback.current = onBusy; }, [onBusy]);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; abort.current?.abort(); callback.current(false); };
  }, []);

  async function upload(file: File) {
    const controller = new AbortController();
    abort.current = controller; setBusy(true); setError(''); onBusy(true);
    try {
      const audio = await uploadAudio(file, file.name, 'upload', controller.signal);
      if (alive.current && !controller.signal.aborted) {
        onChange([...sounds, { ...audio, start: 0, volume: 0.25 }]);
      }
    } catch (e) {
      if (alive.current && !controller.signal.aborted) { setError((e as Error).message); }
    } finally {
      abort.current = null;
      if (alive.current) { setBusy(false); onBusy(false); }
    }
  }

  function change(index: number, patch: Partial<SceneSound>) {
    onChange(sounds.map((clip, i) => i === index ? { ...clip, ...patch } : clip));
  }

  return <Card title="Custom sounds · this scene">
    <p className="hint">Add audio alongside narration. Start times are measured from this scene’s beginning. Clips stop at the scene’s end.</p>
    {sounds.map((clip, i) => <div className="well" key={`${clip.id}:${i}`}>
      <div>{clip.name} · {(clip.duration / 1000).toFixed(2)}s</div>
      <audio ref={node => { if (node) { players.current.set(i, node); } else { players.current.delete(i); } }} controls src={`/api/media/audio/${clip.id}`} onPlay={e => { e.currentTarget.volume = clip.volume; }} />
      <label className="inline"><span>Start · seconds</span><input aria-label={`Start ${clip.name}`} type="number" min="0" max={sceneMs / 1000} step="0.05"
        value={clip.start / 1000} disabled={busy} onChange={e => {
          const start = e.target.valueAsNumber * 1000;
          if (Number.isFinite(start) && start >= 0 && start < sceneMs) { change(i, { start }); }
        }} /></label>
      <label className="range"><span>Volume</span><input aria-label={`Volume ${clip.name}`} type="range" min="0" max="1" step="0.01"
        value={clip.volume} disabled={busy} onChange={e => change(i, { volume: Number(e.target.value) })} /><span>{Math.round(clip.volume * 100)}</span></label>
      {clip.start >= sceneMs && <p className="hint">Starts after this scene ends; move it earlier to hear it.</p>}
      <button type="button" className="btn btn-text btn-danger" disabled={busy} onClick={() => onChange(sounds.filter((_, n) => n !== i))}>Remove {clip.name}</button>
    </div>)}
    <label className="dropZone">Add a sound file<input aria-label="Custom sound file" type="file" accept="audio/*" disabled={busy || sounds.length >= 50} onChange={e => {
      const file = e.target.files?.[0]; if (file) { void upload(file); } e.target.value = '';
    }} /></label>
    {busy && <button type="button" className="btn btn-text" onClick={() => abort.current?.abort()}>Cancel upload</button>}
    <div className="error" role="status">{error}</div>
  </Card>;
}

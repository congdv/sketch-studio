import { useState } from 'react';
import type { Rhythm, RhythmVoice, VoiceLibrary, VoiceProfile } from '../engine/types';
import { RHYTHMS, addVoice, copyVoice, voiceFor } from '../engine/voice';
import { uploadAudio } from '../store/media';
import { Card, Stepper } from './ui';
import { RecordDialog } from './RecordDialog';

const SPEED_STEP = 0.05;
const MIN_SPEED = 0.5;
const MAX_SPEED = 2;
const GAP_STEP_MS = 100;
const MAX_GAP_MS = 3000;
// F5-TTS copies short references best.
const LONG_REFERENCE_MS = 12000;

interface Props {
  library: VoiceLibrary;
  // The voice this project uses.
  activeId: string;
  onLibrary: (library: VoiceLibrary) => void;
  onPick: (id: string) => void;
}

// One reference recording per rhythm: the cloned voice copies its tone and pace.
export function VoiceSetupPanel({ library, activeId, onLibrary, onPick }: Props) {
  const voice = voiceFor(library, activeId);
  const onVoice = (next: VoiceProfile) => onLibrary({ profiles: library.profiles.map((p) => p.id === next.id ? next : p) });
  const pickLast = (next: VoiceLibrary) => { onLibrary(next); onPick(next.profiles[next.profiles.length - 1].id); };
  function remove() {
    if (library.profiles.length < 2 || !window.confirm(`Delete the voice "${voice.name}"? Projects using it switch to the first voice.`)) { return; }
    const next = { profiles: library.profiles.filter((p) => p.id !== voice.id) };
    onLibrary(next);
    onPick(next.profiles[0].id);
  }
  const [busy, setBusy] = useState<Rhythm | null>(null);
  const [error, setError] = useState('');
  // Reference clip lengths, read from their players.
  const [refDurations, setRefDurations] = useState<Record<string, number>>({});
  const onRefDuration = (id: string, ms: number) => setRefDurations((d) => ({ ...d, [id]: ms }));

  const setRhythm = (id: Rhythm, patch: Partial<RhythmVoice>) =>
    onVoice({ ...voice, rhythms: { ...voice.rhythms, [id]: { ...voice.rhythms[id], ...patch } } });

  // Save a reference clip; a recorded one also brings its exact words.
  async function upload(id: Rhythm, data: Blob, name: string, refText?: string) {
    setBusy(id); setError('');
    try {
      const clip = await uploadAudio(data, name, 'recording', new AbortController().signal);
      onRefDuration(clip.id, clip.duration);
      setRhythm(id, { refId: clip.id, refName: name, ...(refText !== undefined && { refText }) });
      setRecording(null);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  }
  const [recording, setRecording] = useState<Rhythm | null>(null);

  return <>
    <div>
      <h2 className="panelTitle">Voice setup</h2>
      <p className="hint">Your voice library is shared by all projects. Pick the voice this project uses.</p>
    </div>
    <Card title="Voice for this project">
      <select className="select" aria-label="Voice" value={voice.id} onChange={(e) => onPick(e.target.value)}>
        {library.profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <label className="field"><span className="fieldLabel">Name</span>
        <input className="input" value={voice.name} onChange={(e) => onVoice({ ...voice, name: e.target.value })} /></label>
      <div className="btnRow">
        <button type="button" className="btn btn-ghost" onClick={() => pickLast(addVoice(library, `Voice ${library.profiles.length + 1}`))}>＋ New</button>
        <button type="button" className="btn btn-ghost" onClick={() => pickLast(copyVoice(library, voice.id))}>⧉ Duplicate</button>
        <button type="button" className="btn btn-ghost btn-danger" disabled={library.profiles.length < 2} onClick={remove}>Delete</button>
      </div>
      <span className="hint">For each rhythm below, add a short recording in that style (5–12s) and type its exact words.</span>
    </Card>
    <Card>
      <Stepper label="Pause between sentences" value={`${(voice.gap / 1000).toFixed(1)}s`}
        onDec={() => onVoice({ ...voice, gap: Math.max(0, voice.gap - GAP_STEP_MS) })}
        onInc={() => onVoice({ ...voice, gap: Math.min(MAX_GAP_MS, voice.gap + GAP_STEP_MS) })} />
    </Card>

    {RHYTHMS.map((r) => {
      const v = voice.rhythms[r.id];
      const length = v.refId ? refDurations[v.refId] : undefined;
      return <Card key={r.id} title={<span className={`rhythmDot ${r.id}`}>{r.label}</span>}>
        <span className="hint">{r.purpose} · “{r.example}”</span>
        {v.refId && <div className="well">
          <div>{v.refName ?? 'Reference clip'} {length !== undefined && <span className="hint">· {(length / 1000).toFixed(1)}s</span>}</div>
          <audio controls src={`/api/media/audio/${v.refId}`} onLoadedMetadata={(e) => onRefDuration(v.refId!, e.currentTarget.duration * 1000)} />
          {length !== undefined && length > LONG_REFERENCE_MS && <span className="error">Over 12s: F5-TTS works best with a shorter clip.</span>}
        </div>}
        <button type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => setRecording(r.id)}>
          ● {v.refId ? 'Record again' : 'Record a reference'}</button>
        <label className="dropZone">{busy === r.id ? 'Adding…' : v.refId ? '⤒ Or replace with a file' : '⤒ Or add an audio file'}
          <input type="file" accept="audio/*" disabled={busy !== null} onChange={(e) => {
            const file = e.target.files?.[0]; if (file) { void upload(r.id, file, file.name); } e.target.value = '';
          }} /></label>
        <label className="field"><span className="fieldLabel">Exact words in the clip</span>
          <textarea className="textarea" rows={2} value={v.refText} placeholder="Leave empty to transcribe automatically (slower)"
            onChange={(e) => setRhythm(r.id, { refText: e.target.value })} /></label>
        <Stepper label="Speed" value={`${v.speed.toFixed(2)}×`}
          onDec={() => setRhythm(r.id, { speed: Math.max(MIN_SPEED, Math.round((v.speed - SPEED_STEP) * 100) / 100) })}
          onInc={() => setRhythm(r.id, { speed: Math.min(MAX_SPEED, Math.round((v.speed + SPEED_STEP) * 100) / 100) })} />
      </Card>;
    })}
    <div className="error" role="status">{error}</div>
    {recording && <RecordDialog rhythm={recording} saving={busy !== null} onClose={() => setRecording(null)}
      onUse={(clip, script) => void upload(recording, clip, `Recorded · ${recording}`, script)} />}
  </>;
}

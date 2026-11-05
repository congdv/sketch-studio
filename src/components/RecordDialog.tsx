import { useEffect, useRef, useState } from 'react';
import type { Rhythm } from '../engine/types';
import { RHYTHMS, readingScript, samplePace } from '../engine/voice';
import { canSpeak, speak, stopSpeaking } from '../store/speech';
import { Button } from './ui';
import { Variant } from './variant';

const TICK_MS = 100;
// F5-TTS copies 5-12s references best; stop on its own a little after that.
const MIN_GOOD_MS = 4000;
const MAX_GOOD_MS = 12000;
const AUTO_STOP_MS = 15000;

const Step = { Ready: 'ready', Recording: 'recording', Done: 'done' } as const;
type Step = typeof Step[keyof typeof Step];

interface Props {
  rhythm: Rhythm;
  saving: boolean;
  onUse: (clip: Blob, script: string) => void;
  onClose: () => void;
}

// Shows a sentence in the rhythm's mood, records the user reading it, and hands back clip + exact words.
export function RecordDialog({ rhythm, saving, onUse, onClose }: Props) {
  const info = RHYTHMS.find((r) => r.id === rhythm)!;
  const [pick, setPick] = useState(0);
  const [step, setStep] = useState<Step>(Step.Ready);
  const [elapsed, setElapsed] = useState(0);
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState('');
  const [hearing, setHearing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const script = readingScript(rhythm, pick);

  // Open as a modal; release the mic and timer on close.
  useEffect(() => {
    dialog.current?.showModal();
    return () => {
      stopSpeaking();
      window.clearInterval(timer.current);
      if (recorder.current?.state === 'recording') { recorder.current.stop(); }
    };
  }, []);
  useEffect(() => () => { if (clip) { URL.revokeObjectURL(clip.url); } }, [clip]);

  // Play or stop the example reading of the sentence.
  function hear() {
    if (hearing) { stopSpeaking(); setHearing(false); return; }
    setHearing(true);
    speak(script, samplePace(rhythm), () => setHearing(false));
  }

  async function start() {
    stopSpeaking(); setHearing(false);
    setError(''); setClip(null);
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(media);
      const parts: Blob[] = [];
      const began = Date.now();
      recorder.current = rec;
      rec.ondataavailable = (e) => { if (e.data.size) { parts.push(e.data); } };
      rec.onstop = () => {
        window.clearInterval(timer.current);
        media.getTracks().forEach((t) => t.stop());
        const blob = new Blob(parts, { type: rec.mimeType });
        setClip({ blob, url: URL.createObjectURL(blob) });
        setStep(Step.Done);
      };
      rec.start();
      setElapsed(0); setStep(Step.Recording);
      timer.current = window.setInterval(() => {
        const ms = Date.now() - began;
        setElapsed(ms);
        if (ms >= AUTO_STOP_MS && rec.state === 'recording') { rec.stop(); }
      }, TICK_MS);
    } catch (e) { setError(`Could not use the microphone: ${(e as Error).message}`); }
  }

  const stop = () => { if (recorder.current?.state === 'recording') { recorder.current.stop(); } };
  const recording = step === Step.Recording;
  const seconds = (elapsed / 1000).toFixed(1);
  const lengthHint = elapsed < MIN_GOOD_MS ? 'A bit short. Read the whole sentence.'
    : elapsed > MAX_GOOD_MS ? 'Over 12s. Try reading a little faster.' : '';

  return <dialog ref={dialog} className="recordDialog" aria-label={`Record ${info.label} reference`}
    onCancel={(e) => { e.preventDefault(); if (!recording && !saving) { onClose(); } }}>
    <h2 className="panelTitle"><span className={`rhythmDot ${rhythm}`}>Record · {info.label}</span></h2>
    <p className="hint">Read this out loud in a {info.label.toLowerCase()} voice ({info.purpose.toLowerCase()}). Quiet room, mic close, natural pace.</p>

    <blockquote className="readScript">{script}</blockquote>
    <div className="btnRow">
      {canSpeak() && <button type="button" className="btn btn-ghost" disabled={recording} onClick={hear}>
        {hearing ? '■ Stop example' : '🔊 Hear an example'}</button>}
      <button type="button" className="btn btn-ghost" disabled={recording || saving}
        onClick={() => { stopSpeaking(); setHearing(false); setPick((p) => p + 1); setClip(null); setStep(Step.Ready); }}>↻ Another sentence</button>
    </div>
    {canSpeak() && <span className="hint">The example is a computer voice showing the pace and pitch. Copy the feel, not the voice.</span>}

    <div className="recordRow">
      {recording
        ? <Button className="btn-danger" onClick={stop}>■ Stop · {seconds}s</Button>
        : <Button variant={Variant.Primary} disabled={saving} onClick={() => void start()}>● {clip ? 'Record again' : 'Start recording'}</Button>}
      {clip && !recording && <audio controls src={clip.url} />}
    </div>
    {step === Step.Done && <span className="hint">{seconds}s{lengthHint ? ` · ${lengthHint}` : ' · good length'}</span>}
    <div className="error" role="status">{error}</div>

    <div className="btnRow">
      <Button variant={Variant.Text} disabled={recording || saving} onClick={onClose}>Cancel</Button>
      <Button variant={Variant.Success} disabled={!clip || recording || saving} onClick={() => clip && onUse(clip.blob, script)}>
        {saving ? 'Saving…' : '✓ Use this clip'}</Button>
    </div>
  </dialog>;
}

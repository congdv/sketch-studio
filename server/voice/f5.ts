import { access, readFile, rm } from 'node:fs/promises';
import { FFMPEG } from '../media/process.ts';
import { delimiter, dirname, join, resolve } from 'node:path';
import type { SceneAudio } from '../../src/engine/types.ts';
import { AUDIO_DIR, readAudio, saveAudio } from '../media/audio.ts';
import { jsonWorker, type Worker } from './worker.ts';
import { voicePython } from './python.ts';

// Cloned voice: the user's local F5-TTS speaks a sentence in the style of a reference clip.
//   F5_TTS_PYTHON  Python with f5-tts installed (overrides the managed environment)
//   F5_DEVICE      cpu or mps, if the default device misbehaves

const SCRIPT = resolve('server/voice/f5_worker.py');
const LINE_TIMEOUT_MS = 240_000;
const MAX_TEXT = 1000;
const MIN_SPEED = 0.5;
const MAX_SPEED = 2;

export interface CloneRequest { text: string; refId: string; refText: string; speed: number }

let shared: Worker | null = null;

// One worker for the whole server, so the model loads once.
function defaultWorker(): Worker {
  const python = voicePython();
  if (!python) { throw new Error('Run npm run setup -- --f5 and restart Studio.'); }
  const env = { ...process.env, PATH: dirname(FFMPEG) + delimiter + process.env.PATH };
  shared ??= jsonWorker(python, ['-I', '-u', SCRIPT], env);
  return shared;
}

export async function cloneStatus(): Promise<{ available: boolean; python: string }> {
  const python = voicePython();
  try { await access(python); return { available: true, python }; }
  catch { return { available: false, python }; }
}

export async function cloneLine(input: CloneRequest, signal: AbortSignal, worker = defaultWorker()): Promise<SceneAudio> {
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (!text || text.length > MAX_TEXT) { throw new Error(`Write a sentence of 1–${MAX_TEXT} characters`); }
  if (!Number.isFinite(input.speed) || input.speed < MIN_SPEED || input.speed > MAX_SPEED) {
    throw new Error(`Speed must be between ${MIN_SPEED} and ${MAX_SPEED}`);
  }
  if (typeof input.refText !== 'string' || input.refText.length > MAX_TEXT) { throw new Error('Reference text is too long'); }

  const ref = await readAudio(input.refId);
  const out = join(AUDIO_DIR, `${crypto.randomUUID()}.clone.wav`);
  try {
    await worker.request({ ref: ref.path, refText: input.refText, text, speed: input.speed, out }, LINE_TIMEOUT_MS, signal);
    return await saveAudio(await readFile(out), text.slice(0, 80), 'clone', signal);
  } finally { await rm(out, { force: true }); }
}

// Stop the shared worker (and free the model) when the dev server closes or restarts.
export function stopClone() {
  shared?.stop();
  shared = null;
}

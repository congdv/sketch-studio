import { SOUND_LIBRARY, type SoundEvent, type SoundKind } from '../engine/sounds.ts';

export interface SoundAudio {
  prepare(kinds: SoundKind[]): Promise<void>;
  resume(): Promise<void>;
  now(): number;
  schedule(event: SoundEvent, at: number, offset: number, duration: number): () => void;
  close(): void;
}

function browserAudio(): SoundAudio {
  let context: AudioContext | undefined;
  const buffers = new Map<SoundKind, Promise<AudioBuffer>>();
  const decoded = new Map<SoundKind, AudioBuffer>();
  const get = () => context ??= new AudioContext();
  return {
    async prepare(kinds) {
      const ctx = get();
      await Promise.all(kinds.map(kind => {
        let buffer = buffers.get(kind);
        if (!buffer) {
          buffer = fetch(SOUND_LIBRARY[kind].url).then(async response => {
            if (!response.ok) { throw new Error(`Could not load ${SOUND_LIBRARY[kind].label}`); }
            const data = await ctx.decodeAudioData(await response.arrayBuffer());
            decoded.set(kind, data);
            return data;
          }).catch(error => { buffers.delete(kind); throw error; });
          buffers.set(kind, buffer);
        }
        return buffer;
      }));
    },
    async resume() { await get().resume(); },
    now: () => get().currentTime,
    schedule(event, at, offset, duration) {
      const ctx = get();
      const source = ctx.createBufferSource();
      source.buffer = decoded.get(event.kind)!;
      const gain = ctx.createGain();
      const edge = Math.min(0.005, duration / 2);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(event.volume, at + edge);
      gain.gain.setValueAtTime(event.volume, at + duration - edge);
      gain.gain.linearRampToValueAtTime(0, at + duration);
      source.connect(gain); gain.connect(ctx.destination);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      source.start(at, offset, duration);
      return () => { source.stop(); source.disconnect(); gain.disconnect(); };
    },
    close() {
      if (context) { void context.close(); context = undefined; }
      buffers.clear(); decoded.clear();
    },
  };
}

export function createSoundPlayer(audio: SoundAudio = browserAudio()) {
  let generation = 0;
  let sources: (() => void)[] = [];
  function stop() {
    generation++;
    sources.forEach(cancel => cancel());
    sources = [];
  }
  async function play(events: SoundEvent[], startMs: number) {
    stop();
    const token = generation;
    const remaining = events.filter(e => e.start + e.duration > startMs);
    if (!remaining.length) { return; }
    try {
      // Resume in the click handler, before any asset-loading await.
      await Promise.all([audio.prepare([...new Set(remaining.map(e => e.kind))]), audio.resume()]);
      if (generation !== token) { return; }
      const began = audio.now();
      for (const event of remaining) {
        const offset = Math.max(0, startMs - event.start);
        sources.push(audio.schedule(event, began + Math.max(0, event.start - startMs) / 1000, offset / 1000, (event.duration - offset) / 1000));
      }
    } catch (error) {
      if (generation !== token) { return; }
      stop();
      throw error;
    }
  }
  return { play, stop, dispose() { stop(); audio.close(); } };
}

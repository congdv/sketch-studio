import test from 'node:test';
import assert from 'node:assert/strict';
import { createSoundPlayer, type SoundAudio } from '../src/store/soundPlayback.ts';
import type { SoundEvent } from '../src/engine/sounds.ts';

// Web Audio is a browser-only side effect; record scheduled sample windows.
function audio(prepare = async () => {}) {
  const windows: { start: number; offset: number; duration: number; volume: number; stopped: boolean }[] = [];
  let closed = false;
  const adapter: SoundAudio = {
    prepare, resume: async () => {}, now: () => 10,
    schedule(event, start, offset, duration) {
      const window = { start, offset, duration, volume: event.volume, stopped: false };
      windows.push(window);
      return () => { window.stopped = true; };
    },
    close() { closed = true; },
  };
  return { adapter, windows, closed: () => closed };
}
const events: SoundEvent[] = [
  { kind: 'pop', start: 500, duration: 180, volume: 0.2 },
  { kind: 'whoosh', start: 1000, duration: 320, volume: 0.1 },
];

test('playback schedules effects against one clock and resumes remaining samples', async () => {
  const backend = audio();
  const player = createSoundPlayer(backend.adapter);
  await player.play(events, 600);
  assert.deepEqual(backend.windows.map(w => [w.start, w.offset, w.duration, w.volume]), [[10, 0.1, 0.08, 0.2], [10.4, 0, 0.32, 0.1]]);
  player.stop();
  assert.ok(backend.windows.every(w => w.stopped));
});

test('replay clears old sources and skips already finished sounds', async () => {
  const backend = audio();
  const player = createSoundPlayer(backend.adapter);
  await player.play(events, 0);
  await player.play(events, 900);
  assert.equal(backend.windows.length, 3);
  assert.ok(backend.windows.slice(0, 2).every(w => w.stopped));
  assert.equal(backend.windows[2].start, 10.1);
  player.dispose();
  assert.equal(backend.windows[2].stopped, true);
  assert.equal(backend.closed(), true);
});

test('stopping during loading prevents stale sounds after seek or project change', async () => {
  let ready!: () => void;
  const backend = audio(() => new Promise<void>(resolve => { ready = resolve; }));
  const player = createSoundPlayer(backend.adapter);
  const loading = player.play(events, 0);
  player.stop();
  ready();
  await loading;
  assert.deepEqual(backend.windows, []);
});

test('a playback error clears partially scheduled sources', async () => {
  const backend = audio();
  const schedule = backend.adapter.schedule;
  let count = 0;
  backend.adapter.schedule = (...args) => {
    if (++count === 2) { throw new Error('Audio device lost'); }
    return schedule(...args);
  };
  const player = createSoundPlayer(backend.adapter);
  await assert.rejects(player.play(events, 0), /Audio device lost/);
  assert.equal(backend.windows[0].stopped, true);
});

test('custom audio uses the same seek offsets and cancellation as built-in effects', async () => {
  const backend = audio();
  const player = createSoundPlayer(backend.adapter);
  await player.play([{kind:'custom',audioId:'11111111-1111-4111-8111-111111111111',start:500,duration:800,volume:.25}],700);
  assert.deepEqual(backend.windows.map(w=>[w.start,w.offset,w.duration,w.volume]),[[10,.2,.6,.25]]);
  player.stop();
  assert.equal(backend.windows[0].stopped,true);
});

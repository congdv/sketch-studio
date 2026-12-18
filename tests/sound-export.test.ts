import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeProject } from '../server/media/export.ts';
import { exportProject } from '../server/media/validate.ts';
import { FFMPEG, run } from '../server/media/process.ts';
import { saveAudio, AUDIO_DIR } from '../server/media/audio.ts';
import { DEFAULT_ANIMATION } from '../src/engine/timeline.ts';
import type { Project } from '../src/engine/types.ts';

function fixture(): Project {
  return { id: 'sound-export', name: 'Sound export', size: [100, 100], soundEffects: { enabled: true, volume: 1 }, scenes: [
    { caption: '', duration: 1000, elements: [{ type: 'rect', x: 10, y: 10, w: 20, h: 20, animation: { ...DEFAULT_ANIMATION, entrance: 'pop', start: 400, duration: 100 } }] },
    { caption: '', duration: 1000, elements: [{ type: 'rect', x: 10, y: 10, w: 20, h: 20, animation: { ...DEFAULT_ANIMATION, entrance: 'pop', start: 900, duration: 100 } }] },
    { caption: '', duration: 1000, elements: [] },
  ] };
}
async function level(path: string, start: number, duration = 0.06) {
  const info = await run(FFMPEG, ['-ss', String(start), '-i', path, '-t', String(duration), '-vn', '-af', 'volumedetect', '-f', 'null', '-']);
  const value = /mean_volume: ([-\d.]+) dB/.exec(info);
  assert.ok(value, 'Export must have a measurable audio stream');
  return Number(value[1]);
}

test('real MP4 includes effects at scene offsets and trims them at scene boundaries', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-effects-'));
  const output = join(dir, 'effects.mp4');
  try {
    await encodeProject(exportProject(fixture()), output, AbortSignal.timeout(15000), () => {}, { width: 64, height: 64, fps: 2 });
    assert.ok(await level(output, 0.41) > -40, 'First entrance must be audible');
    assert.ok(await level(output, 0.75) < -80, 'Gap must stay silent');
    assert.ok(await level(output, 1.91) > -40, 'Second entrance must use the second scene offset');
    assert.ok(await level(output, 2.05) < -80, 'Sound tail must not leak into the next scene');
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('disabled effects export without an audio stream', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-no-effects-'));
  const output = join(dir, 'silent.mp4');
  try {
    const p = fixture(); p.soundEffects!.enabled = false;
    await encodeProject(exportProject(p), output, AbortSignal.timeout(15000), () => {}, { width: 64, height: 64, fps: 2 });
    const info = await run(FFMPEG, ['-i', output, '-f', 'null', '-']);
    assert.doesNotMatch(info, /Audio:/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('effects mix with narration and looping music without dropping any layer', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-effect-mix-'));
  const output = join(dir, 'mixed.mp4');
  // Short tone doubles as narration and music; no real voice worker is used.
  const samples = 48000;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(48000, 24); wav.writeUInt32LE(96000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) { wav.writeInt16LE(Math.round(Math.sin(i / 48000 * 440 * 2 * Math.PI) * 2000), 44 + i * 2); }
  const audio = await saveAudio(wav, 'Effects mix test', 'upload');
  try {
    const p = fixture(); p.scenes[0].audio = audio;
    p.music = { ...audio, volume: 0.2, loop: true, fadeIn: 0, fadeOut: 50 };
    await encodeProject(exportProject(p), output, AbortSignal.timeout(15000), () => {}, { width: 64, height: 64, fps: 2 });
    const narration = await level(output, 0.01);
    const music = await level(output, 1.5);
    const effect = await level(output, 1.91);
    assert.ok(narration > music + 8, 'Narration remains present');
    assert.ok(music > -60, 'Looping music remains present');
    assert.ok(effect > music + 8, 'Motion effect remains present');
  } finally {
    await rm(dir, { recursive: true, force: true });
    await Promise.all(['wav', 'json'].map(ext => rm(join(AUDIO_DIR, `${audio.id}.${ext}`), { force: true })));
  }
});

test('custom sound mixes with narration and music independently of motion sounds', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-custom-mix-'));
  const output = join(dir, 'mixed.mp4');
  // Two known original samples allow a real level check without a voice worker.
  const { readFile } = await import('node:fs/promises');
  const sample = await readFile(new URL('../public/sounds/pencil.wav', import.meta.url));
  const audio = await saveAudio(sample, 'Custom sound test', 'upload');
  try {
    const p = fixture(); p.soundEffects = {enabled:false,volume:0};
    p.scenes[0].audio = {...audio,volume:.05};
    p.music = {...audio,volume:.02,loop:true,fadeIn:0,fadeOut:0};
    p.scenes[1].sounds = [{...audio,start:800,volume:.8}];
    await encodeProject(exportProject(p), output, AbortSignal.timeout(15000), () => {}, {width:64,height:64,fps:2});
    const background = await level(output,1.5);
    assert.ok(await level(output,.1)>-70,'Narration remains audible');
    assert.ok(await level(output,1.85)>background+10,'Custom clip is audible at the scene offset');
    assert.ok(await level(output,2.05)<background+5,'Custom tail stops at the scene boundary');
  } finally {
    await rm(dir,{recursive:true,force:true});
    await Promise.all(['wav','json'].map(ext=>rm(join(AUDIO_DIR,`${audio.id}.${ext}`),{force:true})));
  }
});

import { mkdir, writeFile } from 'node:fs/promises';
import { SOUND_KINDS, SOUND_LIBRARY } from '../src/engine/sounds.ts';

// Original synthesized effects. Seeded noise keeps checked-in assets reproducible.
const RATE = 48000;
await mkdir(new URL('../public/sounds/', import.meta.url), { recursive: true });
for (const kind of SOUND_KINDS) {
  const samples = Math.round(SOUND_LIBRARY[kind].duration / 1000 * RATE);
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40);
  let seed = 92831;
  let smooth = 0;
  let phase = 0;
  for (let i = 0; i < samples; i++) {
    const t = i / RATE;
    const u = i / (samples - 1);
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    smooth += 0.18 * (noise - smooth);
    const edge = Math.min(1, t / 0.008, (samples - 1 - i) / RATE / 0.02);
    let value: number;
    if (kind === 'pop' || kind === 'boop') {
      const frequency = kind === 'pop' ? 700 * Math.exp(-u * 5) + 90 : 440 + 180 * Math.sin(u * Math.PI);
      phase += Math.PI * 2 * frequency / RATE;
      value = Math.sin(phase) * Math.exp(-u * (kind === 'pop' ? 7 : 4)) * 0.65;
    } else if (kind === 'pencil') {
      const scratch = noise - smooth;
      const gesture = 0.25 + 0.75 * Math.pow(Math.sin(t * 27), 2);
      value = scratch * gesture * 0.3 * Math.sin(Math.PI * u);
    } else {
      const swell = Math.pow(Math.sin(Math.PI * u), 2);
      value = smooth * swell * 1.2 + noise * swell * 0.06;
      if (kind === 'swoosh') { value *= 1 - u * 0.5; }
    }
    wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value * edge)) * 32767), 44 + i * 2);
  }
  await writeFile(new URL(`../public/sounds/${kind}.wav`, import.meta.url), wav);
}

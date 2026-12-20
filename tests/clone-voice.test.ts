import './temporary-media.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveAudio } from '../server/media/audio.ts';
import { cloneLine } from '../server/voice/f5.ts';
import { jsonWorker } from '../server/voice/worker.ts';

// One second of tone as a WAV file.
function tone() {
  const data = Buffer.alloc(44 + 48000); data.write('RIFF'); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(24000, 24); data.writeUInt32LE(48000, 28);
  data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(48000, 40);
  for (let i = 0; i < 24000; i++) { data.writeInt16LE(Math.round(Math.sin(i * 440 * 2 * Math.PI / 24000) * 1000), 44 + i * 2); }
  return data;
}

// Fake F5 worker: copies the reference clip to the requested output file.
const fakeF5 = () => jsonWorker(process.execPath, ['-e', `
const fs = require('fs'); const rl = require('readline').createInterface({ input: process.stdin });
console.log(JSON.stringify({ ready: true }));
rl.on('line', (line) => { const r = JSON.parse(line);
  if (!r.text || !r.ref || !r.out) { console.log(JSON.stringify({ id: r.id, ok: false, error: 'bad request' })); return; }
  fs.copyFileSync(r.ref, r.out); console.log(JSON.stringify({ id: r.id, ok: true })); });
`]);

test('cloneLine turns one sentence into a saved clip in the cloned voice', async () => {
  const ref = await saveAudio(tone(), 'Curious reference', 'recording');
  const worker = fakeF5();
  try {
    const clip = await cloneLine({ text: 'But why does Canada have ten provinces?', refId: ref.id, refText: 'A sample.', speed: 1 }, new AbortController().signal, worker);
    assert.equal(clip.source, 'clone');
    assert.equal(clip.duration, 1000);
    assert.match(clip.name, /But why does Canada/);
  } finally { worker.stop(); }
});

test('cloneLine checks its input before running the voice engine', async () => {
  const worker = fakeF5();
  const ok = { text: 'Hi.', refId: crypto.randomUUID(), refText: '', speed: 1 };
  try {
    await assert.rejects(cloneLine({ ...ok, text: ' ' }, new AbortController().signal, worker), /sentence/);
    await assert.rejects(cloneLine({ ...ok, speed: 5 }, new AbortController().signal, worker), /speed/i);
    await assert.rejects(cloneLine({ ...ok, refId: '../etc/passwd' }, new AbortController().signal, worker), /Invalid audio ID/);
  } finally { worker.stop(); }
});

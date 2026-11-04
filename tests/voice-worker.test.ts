import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jsonWorker } from '../server/voice/worker.ts';

// A fake worker in Node that speaks the same JSON-lines protocol as the F5 Python worker.
const fake = (body: string) => [process.execPath, ['-e', `
const rl = require('readline').createInterface({ input: process.stdin });
console.log('loading model... (noise on stdout)');
console.log(JSON.stringify({ ready: true }));
rl.on('line', (line) => { const req = JSON.parse(line); ${body} });
`]] as const;

test('requests get their own replies, even with noise on stdout', async () => {
  const [cmd, args] = fake(`console.log('tqdm 10%'); console.log(JSON.stringify({ id: req.id, ok: true, echo: req.text.toUpperCase() }));`);
  const w = jsonWorker(cmd, [...args]);
  try {
    const [a, b] = await Promise.all([w.request<{ echo: string }>({ text: 'one' }, 5000), w.request<{ echo: string }>({ text: 'two' }, 5000)]);
    assert.equal(a.echo, 'ONE');
    assert.equal(b.echo, 'TWO');
  } finally { w.stop(); }
});

test('worker errors and timeouts reject with a readable message', async () => {
  const [cmd, args] = fake(`if (req.text === 'bad') { console.log(JSON.stringify({ id: req.id, ok: false, error: 'Reference clip missing' })); }`);
  const w = jsonWorker(cmd, [...args]);
  try {
    await assert.rejects(w.request({ text: 'bad' }, 5000), /Reference clip missing/);
    await assert.rejects(w.request({ text: 'never answered' }, 300), /timed out/i);
  } finally { w.stop(); }
});

test('a cancelled request rejects at once', async () => {
  const [cmd, args] = fake(`setTimeout(() => console.log(JSON.stringify({ id: req.id, ok: true })), 400);`);
  const w = jsonWorker(cmd, [...args]);
  try {
    const abort = new AbortController();
    const pending = w.request({ text: 'slow' }, 5000, abort.signal);
    abort.abort();
    await assert.rejects(pending, /cancel/i);
    const next = await w.request<{ ok: boolean }>({ text: 'next' }, 5000);
    assert.equal(next.ok, true, 'worker keeps running for the next sentence');
  } finally { w.stop(); }
});

test('a worker that exits reports its last error output', async () => {
  const w = jsonWorker(process.execPath, ['-e', 'console.error("No module named f5_tts"); process.exit(1)']);
  await assert.rejects(w.request({ text: 'x' }, 5000), /f5_tts/);
  w.stop();
});

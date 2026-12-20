import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import { agentApi } from '../server/api.ts';
import { storageApi } from '../server/storage/api.ts';

// Exercise the HTTP boundary without opening a listening socket or invoking an agent.
async function request(headers: Record<string, string>, body = '{}', url = '/api/agents/generate', method = 'POST') {
  const plugin = url.startsWith('/api/studio') ? storageApi() : agentApi();
  let middleware: (req: unknown, res: unknown, next: () => void) => void;
  (plugin.configureServer as Function)({ middlewares: { use(fn: typeof middleware) { middleware = fn; } } });
  return new Promise<{ status: number; body: { error: string } }>((resolve, reject) => {
    const req = Object.assign(Readable.from([body]), { url, method, headers });
    const res = Object.assign(new EventEmitter(), {
      status: 0,
      writeHead(status: number) { this.status = status; },
      end(text: string) { resolve({ status: this.status, body: JSON.parse(text) }); },
    });
    middleware(req, res, () => reject(new Error('Unexpected route fallthrough')));
  });
}

test('agent endpoint rejects cross-origin and non-local hosts', async () => {
  assert.equal((await request({ host: '127.0.0.1:5173', origin: 'https://example.com' })).status, 403);
  assert.equal((await request({ host: 'example.com' })).status, 403);
});

test('agent endpoint requires JSON and rejects oversized input', async () => {
  assert.equal((await request({ host: 'localhost:5173' })).status, 415);
  assert.equal((await request({ host: 'localhost:5173', 'content-type': 'application/json' }, 'x'.repeat(2_000_001))).status, 413);
});

test('invalid requests never reach the agent process', async () => {
  const result = await request({ host: 'localhost:5173', origin: 'http://localhost:5173', 'content-type': 'application/json' },
    JSON.stringify({ provider: 'sh', prompt: 'run anything' }));
  assert.equal(result.status, 400);
  assert.equal(result.body.error, 'Choose ChatGPT or Claude Code');
});

test('script and sketch endpoints validate before reaching the agent process', async () => {
  for (const url of ['/api/agents/script', '/api/agents/sketch']) {
    const result = await request({ host: 'localhost:5173', origin: 'http://localhost:5173', 'content-type': 'application/json' },
      JSON.stringify({ provider: 'sh', prompt: 'run anything' }), url);
    assert.equal(result.status, 400);
    assert.equal(result.body.error, 'Choose ChatGPT or Claude Code');
  }
});

test('studio storage is local-only and rejects ids that leave the folder', async () => {
  const local = { host: 'localhost:5173', origin: 'http://localhost:5173', 'content-type': 'application/json' };
  assert.equal((await request({ host: 'example.com' }, '{}', '/api/studio', 'GET')).status, 403);
  assert.equal((await request(local, '{}', '/api/studio/projects/..%2Fevil', 'PUT')).status, 400);
  assert.equal((await request(local, '{}', '/api/studio/secrets/x', 'PUT')).status, 404);
});

test('stale editor requests cannot access a different workspace after a port is reused', async () => {
  const headers = { host: 'localhost:5173', 'x-studio-workspace': 'another-folder' };
  assert.equal((await request(headers, '{}', '/api/studio', 'GET')).status, 409);
});

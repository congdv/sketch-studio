import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import { mediaApi } from '../server/media/api.ts';

// POST to the export endpoint without a socket; resolves with status and body.
async function postExport(body: string) {
  let middleware: (req: unknown, res: unknown, next: () => void) => void;
  (mediaApi().configureServer as Function)({ middlewares: { use(fn: typeof middleware) { middleware = fn; } } });
  return new Promise<{ status: number; body: { error?: string } }>((resolve, reject) => {
    const headers = { host: 'localhost:5173', 'content-type': 'application/json' };
    const req = Object.assign(Readable.from([body]), { url: '/api/media/exports', method: 'POST', headers });
    const res = Object.assign(new EventEmitter(), {
      status: 0, headersSent: false, destroyed: false,
      writeHead(status: number) { this.status = status; },
      end(text: string) { resolve({ status: this.status, body: JSON.parse(text) }); },
    });
    middleware(req, res, () => reject(new Error('Unexpected route fallthrough')));
  });
}

// A long voiced video (40 scenes, maps) is about 3 MB of JSON; Studio saves
// projects up to 20 MB, so export must accept the same size.
test('export accepts a project as large as Studio can save', async () => {
  const project = JSON.stringify({ pad: 'x'.repeat(3_000_000) });
  const { body } = await postExport(project);
  assert.doesNotMatch(body.error ?? '', /too large/);
});

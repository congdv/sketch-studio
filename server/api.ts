import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { agentStatus, generate, generateScene, generateScript, generateSketch } from './agents.ts';

// POST routes: path -> job runner and the response field it fills.
const ROUTES: Record<string, { run: (body: unknown, signal: AbortSignal) => Promise<unknown>; field: string }> = {
  '/api/agents/generate': { run: generate, field: 'component' },
  '/api/agents/script': { run: generateScript, field: 'script' },
  '/api/agents/sketch': { run: generateSketch, field: 'drawings' },
  '/api/agents/scene': { run: generateScene, field: 'scene' },
};

// Sketch requests carry the component library.
const MAX_BODY = 2_000_000;

export function agentApi(): Plugin {
  let busy = false;
  async function handle(req: IncomingMessage, res: ServerResponse, next: () => void) {
    if (!req.url?.startsWith('/api/agents')) { next(); return; }
    const send = (status: number, body: unknown) => {
      if (res.destroyed) { return; }
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    const host = req.headers.host ?? '';
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
      (req.headers.origin && req.headers.origin !== `http://${host}`)) {
      send(403, { error: 'Local same-origin requests only' }); return;
    }
    if (req.url === '/api/agents' && req.method === 'GET') { send(200, await agentStatus()); return; }
    const route = ROUTES[req.url];
    if (!route || req.method !== 'POST') { send(404, { error: 'Not found' }); return; }
    if (!req.headers['content-type']?.startsWith('application/json')) { send(415, { error: 'JSON required' }); return; }
    if (busy) { send(409, { error: 'Another generation is running. Wait or cancel it first.' }); return; }
    busy = true;
    const controller = new AbortController();
    res.on('close', () => controller.abort());
    try {
      let body = '';
      for await (const chunk of req) {
        body += chunk.toString();
        if (body.length > MAX_BODY) { send(413, { error: 'Request too large' }); return; }
      }
      const result = await route.run(JSON.parse(body), controller.signal);
      send(200, { [route.field]: result });
    } catch (error) {
      send(400, { error: error instanceof Error ? error.message.slice(0, 1600) : 'Generation failed' });
    } finally { busy = false; }
  }
  return { name: 'sketch-studio-agents',
    configureServer(server) { server.middlewares.use((req, res, next) => { void handle(req, res, next); }); },
    configurePreviewServer(server) { server.middlewares.use((req, res, next) => { void handle(req, res, next); }); },
  };
}

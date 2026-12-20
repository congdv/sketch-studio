import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { workspaceId, workspaceName } from '../workspace.ts';
import { mkdirSync } from 'node:fs';
import { Collection, DATA_DIR, itemFile, jsonText, readStudio, readVoice, removeItem, writeItem, writeState, writeVoice } from './files.ts';
import { diskMemory, watchStudio, type DiskChange } from './watch.ts';
import { parseComponent } from '../../src/engine/components.ts';
import { exportProject } from '../media/validate.ts';
import { parseVoiceLibrary } from '../../src/engine/voice.ts';

const MAX_BODY = 20_000_000;
const COLLECTIONS = new Set<string>(Object.values(Collection));
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

// Routes:
//   GET    /api/studio                     -> { projects, components, currentId }
//   PUT    /api/studio/state               <- { currentId }
//   GET    /api/studio/voice               -> voice library (one default voice when none)
//   PUT    /api/studio/voice               <- voice library
//   PUT    /api/studio/<collection>/<id>   <- item JSON
//   DELETE /api/studio/<collection>/<id>
// Pushed to the page when a file changes outside the studio (an agent, an editor, git):
//   { collection, id, item }   new or changed, already checked
//   { collection, id, item: null }   deleted
//   { collection, id, error }  unreadable; the page keeps what it has
export const DISK_EVENT = 'studio:disk';

// Check an outside change before the page takes it.
function diskMessage(change: DiskChange) {
  const { collection, id, text } = change;
  if (text === null) { return { collection, id, item: null }; }
  try {
    const value = JSON.parse(text) as { id?: unknown };
    if (value?.id !== id) { throw new Error(`"id" must be "${id}", the file name`); }
    const item = collection === Collection.Components ? parseComponent(value) : (exportProject(value), value);
    return { collection, id, item };
  } catch (e) {
    return { collection, id, error: `${collection}/${id}.json: ${e instanceof Error ? e.message : 'unreadable'}` };
  }
}

export function storageApi(dir = DATA_DIR): Plugin {
  // What this server wrote itself, so the watcher doesn't echo it back.
  const memory = diskMemory();

  async function handle(req: IncomingMessage, res: ServerResponse, next: () => void) {
    if (!req.url?.startsWith('/api/studio')) { next(); return; }
    const send = (status: number, body: unknown) => {
      if (res.destroyed) { return; }
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };

    const host = req.headers.host ?? '';
    if (!LOCAL_HOST.test(host) || (req.headers.origin && req.headers.origin !== `http://${host}`)) {
      send(403, { error: 'Local same-origin requests only' }); return;
    }

    if (req.headers['x-studio-workspace'] && req.headers['x-studio-workspace'] !== workspaceId) {
      send(409, { error: 'Workspace changed. Reopen the original workspace before editing.' }); return;
    }
    try {
      const parts = new URL(req.url, `http://${host}`).pathname.split('/').slice(3).map(decodeURIComponent);
      if (!parts.length && req.method === 'GET') { send(200, { ...await readStudio(dir), workspaceId, workspaceName }); return; }

      const body = async () => {
        let text = '';
        for await (const chunk of req) {
          text += chunk.toString();
          if (text.length > MAX_BODY) { throw new Error('Request too large'); }
        }
        return JSON.parse(text) as unknown;
      };

      if (parts.length === 1 && parts[0] === 'voice') {
        if (req.method === 'GET') { send(200, parseVoiceLibrary(await readVoice(dir))); return; }
        if (req.method === 'PUT') { await writeVoice(dir, parseVoiceLibrary(await body())); send(200, { ok: true }); return; }
      }

      if (parts.length === 1 && parts[0] === 'state' && req.method === 'PUT') {
        const state = await body() as { currentId?: unknown };
        await writeState(dir, { currentId: typeof state.currentId === 'string' ? state.currentId : null });
        send(200, { ok: true }); return;
      }

      const [collection, id] = parts;
      if (parts.length !== 2 || !COLLECTIONS.has(collection)) { send(404, { error: 'Not found' }); return; }
      if (req.method === 'DELETE') {
        memory.removed(itemFile(dir, collection as Collection, id));
        await removeItem(dir, collection as Collection, id); send(200, { ok: true }); return;
      }
      if (req.method !== 'PUT') { send(405, { error: 'Use PUT or DELETE' }); return; }

      const item = await body() as { id?: unknown };
      if (item?.id !== id) { send(400, { error: 'Item id must match the URL' }); return; }
      memory.wrote(itemFile(dir, collection as Collection, id), jsonText(item));
      await writeItem(dir, collection as Collection, id, item);
      send(200, { ok: true });
    } catch (error) {
      send(400, { error: error instanceof Error ? error.message : 'Storage failed' });
    }
  }

  return { name: 'sketch-studio-storage',
    configureServer(server) {
      server.middlewares.use((req, res, next) => { void handle(req, res, next); });
      // Live sync only on a real dev server, which can push to the page and stops the watcher on close.
      if (!server.httpServer) { return; }
      mkdirSync(dir, { recursive: true });
      const stop = watchStudio(dir, memory, (change) => { server.ws.send({ type: 'custom', event: DISK_EVENT, data: diskMessage(change) }); });
      server.httpServer.once('close', stop);
    },
    configurePreviewServer(server) { server.middlewares.use((req, res, next) => { void handle(req, res, next); }); },
  };
}

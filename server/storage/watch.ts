import { watch } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { Collection } from './files.ts';

// Live sync: notice when something other than this server (an agent, an editor,
// git) changes a project or component file, so the open page can reload it.
//
//   agent writes projects/p1.json -> watcher -> settle 150 ms -> read -> news? -> onChange
//   page saves through the API    -> memory.wrote(...) first -> same text -> ignored

const SETTLE_MS = 150;
const ITEM = /^([A-Za-z0-9_-]{1,100})\.json$/;
const COLLECTIONS = new Set<string>(Object.values(Collection));

export interface DiskChange { collection: Collection; id: string; path: string; text: string | null }

// projects/abc.json -> { collection, id }. Temp files, state.json and voice.json -> null.
export function itemPath(rel: string): { collection: Collection; id: string } | null {
  const parts = rel.split(sep);
  if (parts.length !== 2 || !COLLECTIONS.has(parts[0])) { return null; }
  const match = ITEM.exec(parts[1]);
  return match ? { collection: parts[0] as Collection, id: match[1] } : null;
}

// File contents this server wrote or already announced (null = deleted).
export function diskMemory() {
  const known = new Map<string, string | null>();
  return {
    wrote(path: string, text: string) { known.set(path, text); },
    removed(path: string) { known.set(path, null); },
    // True when the file now differs from what we last knew; remembers it.
    isNews(path: string, text: string | null): boolean {
      if (known.has(path) && known.get(path) === text) { return false; }
      known.set(path, text);
      return true;
    },
  };
}

// Watch the data folder. A change is read only after the file settles, so an
// atomic write (temp file + rename) arrives as one change, never as a delete.
export function watchStudio(dir: string, memory: ReturnType<typeof diskMemory>, onChange: (change: DiskChange) => void): () => void {
  const timers = new Map<string, NodeJS.Timeout>();

  async function settle(rel: string) {
    timers.delete(rel);
    const item = itemPath(rel);
    if (!item) { return; }
    const path = join(dir, rel);
    const text = await readFile(path, 'utf8').catch(() => null);
    if (memory.isNews(path, text)) { onChange({ ...item, path, text }); }
  }

  const watcher = watch(dir, { recursive: true }, (_event, name) => {
    if (!name || !itemPath(name)) { return; }
    clearTimeout(timers.get(name));
    timers.set(name, setTimeout(() => { void settle(name); }, SETTLE_MS));
  });
  watcher.on('error', () => {});

  return () => {
    watcher.close();
    for (const timer of timers.values()) { clearTimeout(timer); }
  };
}

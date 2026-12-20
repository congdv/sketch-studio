import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { workspaceRoot } from '../workspace.ts';
import { join } from 'node:path';

// Studio data on disk, one pretty JSON file per item so people and agents can read it:
//   studio-data/
//     projects/<id>.json     one lesson: scenes, shapes, narration
//     components/<id>.json   one reusable drawing
//     state.json             { "currentId": "<last opened project>" }
//     voice.json             cloned-voice settings: a reference clip per rhythm
export const DATA_DIR = join(workspaceRoot, 'studio-data');

export const Collection = { Projects: 'projects', Components: 'components' } as const;
export type Collection = typeof Collection[keyof typeof Collection];

export interface StudioState { currentId: string | null }
export interface StudioData extends StudioState { projects: unknown[]; components: unknown[] }

const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/;
const STATE_FILE = 'state.json';
const VOICE_FILE = 'voice.json';
const JSON_INDENT = 2;

function safeId(id: string): string {
  if (!SAFE_ID.test(id)) { throw new Error(`Invalid id: ${id.slice(0, 40)}`); }
  return id;
}

// The exact text written for a value, so the file watcher can recognise its own writes.
export const jsonText = (value: unknown) => `${JSON.stringify(value, null, JSON_INDENT)}\n`;

// Path of one item's file.
export const itemFile = (dir: string, collection: Collection, id: string) => join(dir, collection, `${safeId(id)}.json`);

// Write to a temp file first, then rename, so a crash never leaves half a file.
async function writeJson(path: string, value: unknown) {
  const temp = `${path}.${process.pid}.tmp`;
  await writeFile(temp, jsonText(value));
  await rename(temp, path);
}

async function readJson(path: string): Promise<unknown> {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch { return null; }
}

async function readCollection(dir: string, collection: Collection): Promise<unknown[]> {
  let names: string[];
  try { names = await readdir(join(dir, collection)); }
  catch { return []; }

  const files = names.filter((name) => name.endsWith('.json')).sort();
  const items = await Promise.all(files.map((name) => readJson(join(dir, collection, name))));
  return items.filter((item) => item !== null);
}

export async function readStudio(dir = DATA_DIR): Promise<StudioData> {
  const [projects, components, state] = await Promise.all([
    readCollection(dir, Collection.Projects), readCollection(dir, Collection.Components), readJson(join(dir, STATE_FILE)),
  ]);
  const currentId = (state as StudioState | null)?.currentId ?? null;
  return { projects, components, currentId };
}

export async function writeItem(dir: string, collection: Collection, id: string, value: unknown) {
  const folder = join(dir, collection);
  const file = join(folder, `${safeId(id)}.json`);
  await mkdir(folder, { recursive: true });
  await writeJson(file, value);
}

export async function removeItem(dir: string, collection: Collection, id: string) {
  await rm(join(dir, collection, `${safeId(id)}.json`), { force: true });
}

export async function writeState(dir: string, state: StudioState) {
  await mkdir(dir, { recursive: true });
  await writeJson(join(dir, STATE_FILE), state);
}

// Cloned-voice settings, shared by all projects. null until first saved.
export async function readVoice(dir = DATA_DIR): Promise<unknown> {
  return readJson(join(dir, VOICE_FILE));
}

export async function writeVoice(dir: string, voice: unknown) {
  await mkdir(dir, { recursive: true });
  await writeJson(join(dir, VOICE_FILE), voice);
}

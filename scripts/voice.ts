// `npm run studio -- voice <project> [--scene n]`: narrate scenes with the user's
// cloned voice, the same way the Voice editor does:
//   narration -> sentences (each with a rhythm) -> one F5 clip each -> join -> narration + CC
//
// It talks to the running Studio, so F5 loads once and stays loaded. The project
// file is re-read before every write and only the scene being voiced is changed,
// so edits made in the page meanwhile survive. Finished sentences are saved as they
// arrive: stop and run again to carry on.

import { workspaceId } from '../server/workspace.ts';
import { readStudio, readVoice, writeItem, DATA_DIR } from '../server/storage/files.ts';
import { lineKey, parseVoiceLibrary, sceneWithVoice, syncLines, voiceFor, voicePlan } from '../src/engine/voice.ts';
import type { Project, Scene, SceneAudio, VoiceLine } from '../src/engine/types.ts';

const DEFAULT_URL = 'http://localhost:5173';
const MS_PER_SECOND = 1000;
const secs = (ms: number) => `${(ms / MS_PER_SECOND).toFixed(1)}s`;

// POST to the running Studio's media API.
async function post<T>(url: string, path: string, body: object): Promise<T> {
  const response = await fetch(`${url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Studio-Workspace': workspaceId }, body: JSON.stringify(body) });
  const result = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) { throw new Error(result.error ?? `Studio answered ${response.status}`); }
  return result;
}

async function readProject(id: string): Promise<Project> {
  const project = (await readStudio()).projects.find((p) => (p as Project).id === id) as Project | undefined;
  if (!project) { throw new Error(`Project ${id} is gone`); }
  return project;
}

// Change one scene of the project as it is on disk right now.
async function patchScene(id: string, index: number, change: (scene: Scene) => Scene) {
  const project = await readProject(id);
  const scenes = project.scenes.map((s, i) => i === index ? change(s) : s);
  await writeItem(DATA_DIR, 'projects', id, { ...project, scenes });
}

async function studioReady(url: string) {
  let status: { available?: boolean; python?: string; workspaceId?: string };
  try { status = await (await fetch(`${url}/api/media/clone`)).json() as typeof status; }
  catch { throw new Error(`Studio isn't running at ${url}. Start the editor for this workspace first.`); }
  if (status.workspaceId !== workspaceId) {
    throw new Error('This server belongs to another workspace. Pass --url with the URL printed by this workspace.');
  }
  if (!status.available) { throw new Error(`F5-TTS not found at ${status.python}. Set F5_TTS_PYTHON in .env.local and restart Studio.`); }
}

async function voiceScene(url: string, id: string, index: number): Promise<void> {
  const project = await readProject(id);
  const scene = project.scenes[index];
  const voice = voiceFor(parseVoiceLibrary(await readVoice()), project.voiceId);
  const label = `scene ${index + 1}`;
  const lines: VoiceLine[] = syncLines(scene.narration ?? '', scene.lines);
  if (!lines.length) { console.log(`${label}: no narration, skipped`); return; }

  const { todo, missing } = voicePlan(lines, voice);
  if (missing.length) {
    throw new Error(`${label}: voice "${voice.name}" has no reference clip for ${missing.join(', ')}. Record one in Voice setup, or change those sentences' rhythm.`);
  }

  // One sentence at a time, saved as it arrives.
  for (const [n, i] of todo.entries()) {
    const line = lines[i];
    const ref = voice.rhythms[line.rhythm];
    const started = Date.now();
    const { audio } = await post<{ audio: SceneAudio }>(url, '/api/media/clone', { text: line.text, refId: ref.refId, refText: ref.refText, speed: ref.speed });
    lines[i] = { ...line, clip: { id: audio.id, duration: audio.duration }, clipKey: lineKey(line, voice) };
    await patchScene(id, index, (s) => ({ ...s, lines }));
    console.log(`${label} · ${n + 1}/${todo.length} · ${line.rhythm} · ${secs(audio.duration)} (took ${secs(Date.now() - started)}) · ${line.text}`);
  }

  const { audio } = await post<{ audio: SceneAudio }>(url, '/api/media/audio/join-many',
    { ids: lines.map((l) => l.clip!.id), gap: voice.gap, name: `${scene.title || label} · voice` });
  await patchScene(id, index, (s) => sceneWithVoice(s, lines, audio, voice.gap));
  console.log(`${label}: narration ${secs(audio.duration)}, ${lines.length} CC lines${todo.length ? '' : ' (all sentences were already done)'}`);
}

export async function runVoice(id: string, options: { scene?: string; url?: string }): Promise<number> {
  const url = (options.url ?? process.env.STUDIO_URL ?? DEFAULT_URL).replace(/\/$/, '');
  await studioReady(url);
  const project = await readProject(id);
  const all = project.scenes.map((_, i) => i);
  const indexes = options.scene === undefined ? all : [Number(options.scene) - 1];
  if (indexes.some((i) => !Number.isInteger(i) || i < 0 || i >= project.scenes.length)) {
    throw new Error(`--scene must be 1–${project.scenes.length}`);
  }
  console.log(`Voicing ${project.name} with your cloned voice. The first sentence takes ~20s while F5 loads.`);
  for (const i of indexes) { await voiceScene(url, id, i); }
  console.log('Done. Listen in the Voice editor and use ↻ on any sentence that sounds wrong.');
  return 0;
}

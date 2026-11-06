import { parseComponent } from '../engine/components';
import type { DrawingComponent, Project } from '../engine/types';
import { loadComponents } from './components';
import { loadCurrentId, loadProjects } from './projects';
import { changes } from './sync';

// File-based storage through the local server (studio-data/ on disk).
// Browser localStorage is only read once, to copy old work into files.

const API = '/api/studio';
const SAVE_DELAY_MS = 400;

export const SaveState = { Saved: 'saved', Saving: 'saving', Failed: 'failed' } as const;
export type SaveState = typeof SaveState[keyof typeof SaveState];

export interface Studio { projects: Project[]; components: DrawingComponent[]; currentId: string }

async function request(path: string, method: string, body?: unknown) {
  const response = await fetch(`${API}${path}`, { method,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error ?? `Saving failed (${response.status})`);
  }
  return response;
}

function validComponents(list: unknown[]): DrawingComponent[] {
  return list.flatMap((value) => {
    try { return [parseComponent(value)]; } catch { return []; }
  });
}

// Load from files. The first time the folder is empty, copy in the browser's data.
export async function loadStudio(): Promise<Studio> {
  const data = await (await request('', 'GET')).json() as { projects: Project[]; components: unknown[]; currentId: string | null };
  if (data.projects.length) {
    const projects = data.projects;
    const currentId = projects.some((p) => p.id === data.currentId) ? data.currentId! : projects[0].id;
    return { projects, components: validComponents(data.components), currentId };
  }

  const projects = loadProjects();
  const components = loadComponents();
  const currentId = loadCurrentId(projects);
  await Promise.all([
    ...projects.map((p) => request(`/projects/${encodeURIComponent(p.id)}`, 'PUT', p)),
    ...components.map((c) => request(`/components/${encodeURIComponent(c.id)}`, 'PUT', c)),
    request('/state', 'PUT', { currentId }),
  ]);
  return { projects, components, currentId };
}

// Debounced writer for one folder: writes edited items, deletes removed ones.
// accept/forget record changes that are already on disk (made by an agent or
// editor), so they are never written back or deleted.
function folderWriter<T extends { id: string }>(folder: string, initial: T[], report: (task: Promise<void>) => void) {
  const saved = new Map(initial.map((item) => [item.id, JSON.stringify(item)]));
  // Flush the newest list, never one captured when the timer started.
  let latest = initial;
  let timer = 0;

  async function flush() {
    const { put, remove } = changes(saved, latest);
    await Promise.all([
      ...put.map(async (item) => {
        await request(`/${folder}/${encodeURIComponent(item.id)}`, 'PUT', item);
        saved.set(item.id, JSON.stringify(item));
      }),
      ...remove.map(async (id) => {
        await request(`/${folder}/${encodeURIComponent(id)}`, 'DELETE');
        saved.delete(id);
      }),
    ]);
  }

  function save(list: T[]) {
    latest = list;
    const pending = changes(saved, list);
    if (!pending.put.length && !pending.remove.length) { return; }
    window.clearTimeout(timer);
    timer = window.setTimeout(() => report(flush()), SAVE_DELAY_MS);
  }

  function accept(item: T) {
    saved.set(item.id, JSON.stringify(item));
    latest = latest.some((x) => x.id === item.id) ? latest.map((x) => x.id === item.id ? item : x) : [...latest, item];
  }

  function forget(id: string) {
    saved.delete(id);
    latest = latest.filter((x) => x.id !== id);
  }

  return { save, accept, forget };
}

// Savers for the app. onState reports saving progress and failures.
export function startSaving(studio: Studio, onState: (state: SaveState, error?: string) => void) {
  let pending = 0;
  function report(task: Promise<void>) {
    pending++;
    onState(SaveState.Saving);
    task.then(() => { pending--; if (!pending) { onState(SaveState.Saved); } })
      .catch((e: Error) => { pending--; onState(SaveState.Failed, e.message); });
  }

  let currentId = studio.currentId;
  const projects = folderWriter('projects', studio.projects, report);
  const components = folderWriter('components', studio.components, report);
  return {
    projects: projects.save,
    components: components.save,
    // Already on disk: take it in without saving it again.
    acceptProject: projects.accept,
    forgetProject: projects.forget,
    acceptComponent: components.accept,
    forgetComponent: components.forget,
    current(id: string) {
      if (id === currentId) { return; }
      currentId = id;
      report(request('/state', 'PUT', { currentId: id }).then(() => undefined));
    },
  };
}

import type { Project } from "../engine/types";

const STORAGE_KEY = "sketch-studio-projects-v2";
const DEFAULT_SIZE: [number, number] = [744, 860];
const CURRENT_KEY = 'sketch-studio-current-project';

// Persistence driver: the rest of the app only sees Project[].
export function loadProjects(): Project[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed as Project[] : [];
    if (list.length) { return list; }
  } catch {
    // fall through to sample
  }
  return [newProject('Untitled')];
}

export function loadCurrentId(projects: Project[]): string {
  try {
    const saved = localStorage.getItem(CURRENT_KEY);
    if (projects.some(p => p.id === saved)) { return saved!; }
  } catch { /* Use the first project if storage is unavailable. */ }
  return projects[0].id;
}

export function saveCurrentId(id: string): void {
  try { localStorage.setItem(CURRENT_KEY, id); } catch { /* Session-only selection. */ }
}

export function saveProjects(list: Project[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // storage unavailable: session-only
  }
}

export function newProject(name: string): Project {
  return {
    id: crypto.randomUUID(),
    name,
    size: DEFAULT_SIZE,
    scenes: [{ caption: "First scene", elements: [] }],
  };
}

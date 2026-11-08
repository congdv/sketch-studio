import type { Project } from './types.ts';

// Picked shape after the project was reloaded (e.g. changed on disk by an
// agent or another tab): kept while that scene still has a shape at that
// index, so the side panel doesn't jump back to the scene view.
export function keepSelection(selected: number | null, project: Project, sceneIndex: number): number | null {
  if (selected === null) { return null; }
  const scene = project.scenes[sceneIndex];
  if (!scene || selected >= scene.elements.length) { return null; }
  return selected;
}

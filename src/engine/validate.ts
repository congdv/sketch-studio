import type { Project } from "./types";

// Throws a readable Error when user-edited JSON is not a usable project.
export function parseProject(text: string): Project {
  const p = JSON.parse(text) as Partial<Project>;

  if (!Array.isArray(p.scenes) || !p.scenes.length) {
    throw new Error("Need a non-empty scenes array");
  }
  if (!Array.isArray(p.size) || p.size.length !== 2) {
    throw new Error("Need size: [width, height]");
  }

  p.scenes.forEach((s, i) => {
    if (!Array.isArray(s.elements)) {
      throw new Error(`Scene ${i + 1}: elements must be an array`);
    }
  });
  return p as Project;
}

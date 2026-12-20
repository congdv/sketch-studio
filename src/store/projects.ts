import type { Project } from "../engine/types";

const DEFAULT_SIZE: [number, number] = [744, 860];

export function newProject(name: string): Project {
  return {
    id: crypto.randomUUID(),
    name,
    size: DEFAULT_SIZE,
    scenes: [{ caption: "First scene", elements: [] }],
  };
}

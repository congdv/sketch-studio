import type { Cue, DrawingComponent, Project, Scene } from './types.ts';
import { sceneDuration } from './timeline.ts';

// Component editor uses a project-shaped draft, with CC as a silent timing guide.
export function componentDraft(c: DrawingComponent, cues: Cue[] = []): Project {
  const parts: Scene = { caption: '', elements: structuredClone(c.elements), ...(cues.length ? { subtitles: cues } : {}) };
  const lastLine = Math.max(0, ...cues.map(q => q.end));
  return { id: c.id, name: c.name, size: c.size, componentAnimation: c.animation, componentSound: c.sound, cc: false,
    scenes: [lastLine > sceneDuration(parts) ? { ...parts, duration: lastLine } : parts] };
}

export function draftDrawing(draft: Project): DrawingComponent {
  return { id: draft.id, name: draft.name, size: draft.size,
    elements: draft.scenes[0].elements as DrawingComponent['elements'], animation: draft.componentAnimation, sound: draft.componentSound };
}

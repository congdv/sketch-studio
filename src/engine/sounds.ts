import type { ElementAnimation, Project, SoundKind } from './types.ts';
import { elementAnimations, sceneDuration } from './timeline.ts';

export type { SoundKind, SoundChoice } from './types.ts';
export { SOUND_KINDS } from './soundSettings.ts';
export interface SoundEvent { kind: SoundKind; start: number; duration: number; volume: number }
export const DEFAULT_EFFECT_VOLUME = 0.2;
export const SOUND_LIBRARY = {
  pencil: { label: 'Pencil scratch', url: '/sounds/pencil.wav', duration: 700 },
  pop: { label: 'Pop', url: '/sounds/pop.wav', duration: 180 },
  whoosh: { label: 'Whoosh', url: '/sounds/whoosh.wav', duration: 320 },
  boop: { label: 'Boop', url: '/sounds/boop.wav', duration: 200 },
  swoosh: { label: 'Swoosh', url: '/sounds/swoosh.wav', duration: 280 },
} as const;

function entranceSound(a: ElementAnimation): SoundKind | undefined {
  if (a.entrance === 'draw') { return 'pencil'; }
  if (a.entrance === 'pop' || a.entrance === 'grow') { return 'pop'; }
  if (a.entrance === 'slide') { return 'whoosh'; }
  return undefined;
}

// One schedule for playback and export, using only this scene's new elements.
export function soundEvents(project: Project): SoundEvent[] {
  if (!project.soundEffects?.enabled) { return []; }
  const events = new Map<string, SoundEvent>();
  let offset = 0;
  for (const scene of project.scenes) {
    const sceneMs = sceneDuration(scene);
    const animations = elementAnimations(scene);
    scene.elements.forEach((element, i) => {
      const choice = element.sound?.choice ?? 'auto';
      const volume = project.soundEffects!.volume * (element.sound?.volume ?? 1);
      if (choice === 'off' || volume <= 0) { return; }
      const a = animations[i];
      const add = (start: number, auto?: SoundKind, drawMs?: number) => {
        const kind = choice === 'auto' ? auto : choice;
        if (!kind || start >= sceneMs || start < 0) { return; }
        const duration = Math.min(SOUND_LIBRARY[kind].duration, sceneMs - start, kind === 'pencil' ? drawMs ?? Infinity : Infinity);
        if (duration <= 0) { return; }
        const at = offset + start;
        const key = `${at}:${kind}`;
        const previous = events.get(key);
        events.set(key, { kind, start: at, duration: Math.max(duration, previous?.duration ?? 0), volume: Math.max(volume, previous?.volume ?? 0) });
      };
      if (a.entrance !== 'none') { add(a.start, entranceSound(a), a.entrance === 'draw' ? a.duration : undefined); }
      if (a.move) { add(a.move.start, 'whoosh'); }
      if (a.morph) { add(a.morph.start, 'whoosh'); }
      if (a.emphasis) { add(a.emphasis.start, a.emphasis.kind === 'jump' || a.emphasis.kind === 'zoom' ? 'boop' : undefined); }
      if (a.exit && a.exit !== 'none' && a.exitStart !== undefined) { add(a.exitStart, a.exit === 'slide' || a.exit === 'shrink' ? 'swoosh' : undefined); }
    });
    offset += sceneMs;
  }
  return [...events.values()].sort((a, b) => a.start - b.start);
}

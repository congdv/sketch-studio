import type { ElementAnimation, Project, Scene, SoundEffects, SoundKind } from './types.ts';
import { elementAnimations, sceneDuration } from './timeline.ts';

export type { SoundKind, SoundChoice } from './types.ts';
export { SOUND_KINDS } from './soundSettings.ts';
export type SoundEvent = { start: number; duration: number; volume: number } &
  ({ kind: SoundKind; audioId?: never } | { kind: 'custom'; audioId: string });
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

export type ShapeSoundEvent = SoundEvent & { kind: SoundKind; elementIndex: number };

// Keep owners for timeline markers; playback combines identical simultaneous sounds.
export function sceneSoundEvents(scene: Scene, settings?: SoundEffects): ShapeSoundEvent[] {
  if (!settings?.enabled) { return []; }
  const events = new Map<string, ShapeSoundEvent>();
  const sceneMs = sceneDuration(scene);
  const animations = elementAnimations(scene);
  scene.elements.forEach((element, elementIndex) => {
    const choice = element.sound?.choice ?? 'auto';
    const volume = settings.volume * (element.sound?.volume ?? 1);
    if (choice === 'off' || volume <= 0) { return; }
    const a = animations[elementIndex];
    const add = (start: number, auto?: SoundKind, drawMs?: number) => {
      const kind = choice === 'auto' ? auto : choice;
      if (!kind || start >= sceneMs || start < 0) { return; }
      const duration = Math.min(SOUND_LIBRARY[kind].duration, sceneMs - start, kind === 'pencil' ? drawMs ?? Infinity : Infinity);
      if (duration <= 0) { return; }
      const key = `${elementIndex}:${start}:${kind}`;
      const previous = events.get(key);
      events.set(key, { elementIndex, kind, start, duration: Math.max(duration, previous?.duration ?? 0), volume });
    };
    if (a.entrance !== 'none') { add(a.start, entranceSound(a), a.entrance === 'draw' ? a.duration : undefined); }
    if (a.move) { add(a.move.start, 'whoosh'); }
    if (a.morph) { add(a.morph.start, 'whoosh'); }
    if (a.emphasis) { add(a.emphasis.start, a.emphasis.kind === 'jump' || a.emphasis.kind === 'zoom' ? 'boop' : undefined); }
    if (a.exit && a.exit !== 'none' && a.exitStart !== undefined) { add(a.exitStart, a.exit === 'slide' || a.exit === 'shrink' ? 'swoosh' : undefined); }
  });
  return [...events.values()].sort((a, b) => a.start - b.start);
}

// One schedule for playback and export, using only this scene's new elements.
export function soundEvents(project: Project): SoundEvent[] {
  const events = new Map<string, SoundEvent>();
  let offset = 0;
  for (const scene of project.scenes) {
    for (const event of sceneSoundEvents(scene, project.soundEffects)) {
      const start = offset + event.start;
      const key = `${start}:${event.kind}`;
      const previous = events.get(key);
      events.set(key, { kind: event.kind, start, duration: Math.max(event.duration, previous?.duration ?? 0), volume: Math.max(event.volume, previous?.volume ?? 0) });
    }
    for (const clip of scene.sounds ?? []) {
      const duration = Math.min(clip.duration, sceneDuration(scene) - clip.start);
      if (duration > 0 && clip.volume > 0) {
        events.set(`custom:${offset}:${clip.id}:${clip.start}`, { kind: 'custom', audioId: clip.id, start: offset + clip.start, duration, volume: clip.volume });
      }
    }
    offset += sceneDuration(scene);
  }
  return [...events.values()].sort((a, b) => a.start - b.start);
}

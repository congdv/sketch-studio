import type { SceneSound, ShapeSound, SoundEffects, SoundKind } from './types.ts';

export const SOUND_KINDS: SoundKind[] = ['pencil', 'pop', 'whoosh', 'boop', 'swoosh'];

function gain(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error('Sound volume must be between 0 and 1');
  }
  return value;
}

export function parseShapeSound(value: unknown): ShapeSound | undefined {
  if (value === undefined) { return undefined; }
  const s = value as ShapeSound;
  if (!s || !['auto', 'off', ...SOUND_KINDS].includes(s.choice)) { throw new Error('Unknown sound effect choice'); }
  return { choice: s.choice, volume: gain(s.volume) };
}

export function parseSoundEffects(value: unknown): SoundEffects | undefined {
  if (value === undefined) { return undefined; }
  const s = value as SoundEffects;
  if (!s || typeof s.enabled !== 'boolean') { throw new Error('Sound effects must be on or off'); }
  return { enabled: s.enabled, volume: gain(s.volume) };
}

// Custom clips use managed audio assets, never arbitrary paths or remote URLs.
export function parseSceneSounds(value: unknown): SceneSound[] | undefined {
  if (value === undefined) { return undefined; }
  if (!Array.isArray(value) || value.length > 50) { throw new Error('Use at most 50 scene sounds'); }
  return value.map((clip: SceneSound) => {
    if (!clip || typeof clip.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(clip.id) ||
      typeof clip.name !== 'string' || clip.name.length > 120 ||
      !['upload', 'recording', 'openai', 'local', 'music', 'clone'].includes(clip.source) ||
      !Number.isFinite(clip.start) || clip.start < 0 || clip.start > 180000 ||
      !Number.isFinite(clip.duration) || clip.duration <= 0 || clip.duration > 180000) {
      throw new Error('Invalid scene sound clip');
    }
    return { id: clip.id, name: clip.name, source: clip.source, start: clip.start, duration: clip.duration, volume: gain(clip.volume) };
  });
}

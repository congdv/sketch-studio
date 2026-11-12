import type { ShapeSound, SoundEffects, SoundKind } from './types.ts';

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

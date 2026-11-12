import { fileURLToPath } from 'node:url';
import { SOUND_LIBRARY, type SoundEvent, type SoundKind } from '../../src/engine/sounds.ts';

// Reuse each WAV input through asplit instead of opening it once per event.
export function effectMix(events: SoundEvent[], firstInput: number) {
  const kinds = [...new Set(events.map(e => e.kind))];
  const inputs: string[] = [];
  const filters: string[] = [];
  const labels: string[] = [];
  const indexes = new Map<SoundKind, number[]>();
  events.forEach((e, i) => {
    const group = indexes.get(e.kind) ?? [];
    group.push(i); indexes.set(e.kind, group);
  });
  kinds.forEach((kind, input) => {
    inputs.push('-i', fileURLToPath(new URL(`../../public${SOUND_LIBRARY[kind].url}`, import.meta.url)));
    const group = indexes.get(kind)!;
    filters.push(`[${firstInput + input}:a]asplit=${group.length}${group.map(i => `[fxsrc${i}]`).join('')}`);
  });
  events.forEach((e, i) => {
    const duration = e.duration / 1000;
    const edge = Math.min(0.005, duration / 2);
    filters.push(`[fxsrc${i}]atrim=duration=${duration},asetpts=PTS-STARTPTS,afade=t=in:d=${edge},afade=t=out:st=${duration - edge}:d=${edge},volume=${e.volume},adelay=${Math.round(e.start)}:all=1[fx${i}]`);
    labels.push(`[fx${i}]`);
  });
  return { inputs, filters, labels };
}

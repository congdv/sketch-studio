import { fileURLToPath } from 'node:url';
import { SOUND_LIBRARY, type SoundEvent } from '../../src/engine/sounds.ts';

// Reuse each WAV input through asplit instead of opening it once per event.
export function effectMix(events: SoundEvent[], firstInput: number, assets: Map<string, string> = new Map()) {
  const key = (e: SoundEvent) => e.kind === 'custom' ? e.audioId : e.kind;
  const kinds = [...new Set(events.map(key))];
  const inputs: string[] = [];
  const filters: string[] = [];
  const labels: string[] = [];
  const indexes = new Map<string, number[]>();
  events.forEach((e, i) => {
    const group = indexes.get(key(e)) ?? [];
    group.push(i); indexes.set(key(e), group);
  });
  kinds.forEach((kind, input) => {
    const event = events.find(e => key(e) === kind)!;
    const path = event.kind === 'custom' ? assets.get(event.audioId)
      : fileURLToPath(new URL(`../../public${SOUND_LIBRARY[event.kind].url}`, import.meta.url));
    if (!path) { throw new Error('Missing custom sound asset'); }
    inputs.push('-i', path);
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

import { workspaceFetch } from './workspace';
import type { VoiceLibrary } from '../engine/types';
import { parseVoiceLibrary } from '../engine/voice';

// Voice library (cloned voices), kept in studio-data/voice.json for all projects.
export async function loadVoices(): Promise<VoiceLibrary> {
  const response = await workspaceFetch('/api/studio/voice');
  if (!response.ok) { throw new Error('Could not load the voice library'); }
  return parseVoiceLibrary(await response.json());
}

export async function saveVoices(library: VoiceLibrary): Promise<void> {
  const response = await workspaceFetch('/api/studio/voice', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(library) });
  if (!response.ok) { throw new Error((await response.json().catch(() => ({}))).error ?? 'Could not save the voice library'); }
}

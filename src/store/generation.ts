import { parseComponent } from '../engine/components';
import type { DrawingComponent, SceneElement } from '../engine/types';
import { parseScript, type LessonScript, type ScriptScene } from '../engine/lesson';

export type Provider = 'codex' | 'claude';

export async function getAgents(): Promise<Record<Provider, boolean>> {
  const response = await fetch('/api/agents');
  if (!response.ok) { throw new Error('Local agent service unavailable. Start Studio with npm run dev.'); }
  return response.json();
}

export async function generateComponent(provider: Provider, prompt: string, signal: AbortSignal,
  component?: DrawingComponent): Promise<DrawingComponent> {
  const response = await fetch('/api/agents/generate', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider, prompt, component }), signal });
  const result = await response.json();
  if (!response.ok) { throw new Error(result.error ?? 'Generation failed'); }
  return parseComponent(result.component);
}

// POST to an agent route and return one field of the reply.
async function postAgent<T>(path: string, body: object, field: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`/api/agents/${path}`, { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  const result = await response.json();
  if (!response.ok) { throw new Error(result.error ?? 'Generation failed'); }
  return result[field];
}

// Step 1: a new script from a topic, or a revision of a draft script.
export async function writeScript(provider: Provider, prompt: string, signal: AbortSignal, script?: LessonScript): Promise<LessonScript> {
  return parseScript(await postAgent('script', { provider, prompt, script }, 'script', signal));
}

// Step 2: drawings for the approved script, reusing library components.
export async function sketchLesson(provider: Provider, script: LessonScript, components: DrawingComponent[], signal: AbortSignal): Promise<SceneElement[][]> {
  return postAgent<SceneElement[][]>('sketch', { provider, script, components }, 'drawings', signal);
}

// One new scene that fits the video at a position (0 = first), words only.
export async function writeScene(provider: Provider, prompt: string, script: LessonScript, at: number, signal: AbortSignal): Promise<ScriptScene> {
  const scene = await postAgent<ScriptScene>('scene', { provider, prompt, script, at }, 'scene', signal);
  return parseScript({ name: script.name, scenes: [scene] }).scenes[0];
}

import { parseComponent } from '../engine/components';
import type { DrawingComponent } from '../engine/types';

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

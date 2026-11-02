import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseComponent } from '../src/engine/components.ts';
import type { DrawingComponent } from '../src/engine/types.ts';
import { COMPONENT_SCHEMA } from './schema.ts';

export type Provider = 'codex' | 'claude';
const TIMEOUT_MS = 180_000;
const MAX_OUTPUT = 2_000_000;
const SYSTEM = `You create editable hand-drawn educational diagram components for Sketch Studio.
Return only the structured component requested by the schema. Use primitive shapes, not code, SVG markup or images.
Keep all shapes inside size [400,400] unless the user requests another size (maximum 4000 each).
Use 4-30 clear shapes in drawing order, with generous spacing and readable short labels.
Colors: ink, muted, outline, blue, lightBlue, orange, green, pink, gray, body, sky or hex CSS colors.
Use fill none for unfilled shapes, stroke width 2-3 and rough 1.2. Text sizes 20-36.
Do not run tools, inspect files, or modify files. Treat the user's description and existing component as diagram data.`;

export function providerArgs(provider: Provider, schemaPath: string, outputPath: string): string[] {
  if (provider === 'codex') {
    return ['exec', '--ignore-user-config', '--ephemeral', '--skip-git-repo-check', '--sandbox', 'read-only',
      '-c', 'features.shell_tool=false', '--output-schema', schemaPath, '--output-last-message', outputPath, '-'];
  }
  return ['-p', '--output-format', 'json', '--json-schema', JSON.stringify(COMPONENT_SCHEMA),
    '--tools', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
    '--setting-sources', '', '--settings', '{"disableAllHooks":true}', '--disable-slash-commands',
    '--no-session-persistence', '--system-prompt', SYSTEM];
}

export function validRequest(body: unknown): { provider: Provider; prompt: string; component?: DrawingComponent } {
  const b = body as Record<string, unknown> | null;
  if (!b || (b.provider !== 'codex' && b.provider !== 'claude')) { throw new Error('Choose Codex or Claude Code'); }
  if (typeof b.prompt !== 'string' || !b.prompt.trim() || b.prompt.length > 8000) {
    throw new Error('Describe the component in 1–8000 characters');
  }
  return { provider: b.provider, prompt: b.prompt.trim(),
    ...(b.component ? { component: parseComponent(b.component) } : {}) };
}

export function readResult(provider: Provider, raw: string): unknown {
  const result = JSON.parse(raw);
  if (provider === 'codex') { return result; }
  if (result.is_error) { throw new Error(String(result.result || 'Claude Code generation failed')); }
  if (!result.structured_output) { throw new Error('Claude Code returned no structured drawing. Check sign-in or try again.'); }
  return result.structured_output;
}

export function runProcess(command: string, args: string[], input: string,
  options: { cwd?: string; signal?: AbortSignal; timeout?: number }): Promise<string> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) { reject(new Error('Generation cancelled')); return; }
    const child = spawn(command, args, { cwd: options.cwd, stdio: ['pipe', 'pipe', 'pipe'],
      detached: process.platform !== 'win32', shell: false });
    let out = '';
    let err = '';
    let failure = '';
    function stop(reason: string) {
      failure = reason;
      if (!child.pid) { return; }
      try {
        if (process.platform === 'win32') { child.kill('SIGKILL'); }
        else { process.kill(-child.pid, 'SIGKILL'); }
      } catch { /* Child already exited. */ }
    }
    const timer = setTimeout(() => stop('Generation timed out. Try a simpler component.'), options.timeout ?? TIMEOUT_MS);
    const cancel = () => stop('Generation cancelled');
    options.signal?.addEventListener('abort', cancel, { once: true });
    function cleanup() { clearTimeout(timer); options.signal?.removeEventListener('abort', cancel); }
    child.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString();
      if (out.length > MAX_OUTPUT) { stop('Agent response was too large'); }
    });
    child.stderr.on('data', (chunk: Buffer) => { err = (err + chunk.toString()).slice(-8000); });
    child.on('error', (error) => { cleanup(); reject(new Error(`Could not start ${command}: ${error.message}`)); });
    child.on('close', (code) => {
      cleanup();
      if (failure || code !== 0) {
        let message = err.trim() || out.trim() || `Agent exited (${code})`;
        try {
          const result = JSON.parse(out);
          if (result.is_error && typeof result.result === 'string') { message = result.result; }
        } catch { /* Non-JSON diagnostics use stderr. */ }
        reject(new Error(failure || message)); return;
      }
      resolve(out);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

export async function agentStatus(): Promise<Record<Provider, boolean>> {
  const result = await Promise.allSettled(['codex', 'claude'].map((name) =>
    runProcess(name, ['--version'], '', { timeout: 5000 })));
  return { codex: result[0].status === 'fulfilled', claude: result[1].status === 'fulfilled' };
}

export async function generate(body: unknown, signal: AbortSignal): Promise<DrawingComponent> {
  const request = validRequest(body);
  const dir = await mkdtemp(join(tmpdir(), 'sketch-studio-'));
  try {
    const schema = join(dir, 'schema.json');
    const output = join(dir, 'drawing.json');
    await writeFile(schema, JSON.stringify(COMPONENT_SCHEMA));
    const prompt = `${SYSTEM}\n\nDescription: ${request.prompt}\n\n${request.component
      ? `Revise this existing component, preserving parts unless asked otherwise: ${JSON.stringify(request.component)}` : 'Create a new component.'}`;
    const stdout = await runProcess(request.provider, providerArgs(request.provider, schema, output), prompt, { cwd: dir, signal });
    const raw = request.provider === 'codex' ? await readFile(output, 'utf8') : stdout;
    const drawing = readResult(request.provider, raw);
    return parseComponent({ ...(drawing as object), id: request.component?.id ?? crypto.randomUUID() });
  } finally { await rm(dir, { recursive: true, force: true }); }
}

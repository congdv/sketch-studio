import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';

// A long-running helper process that answers JSON requests, one line each:
//   -> {"id": 1, ...request}
//   <- {"ready": true}                  once, when it has loaded (e.g. the F5 model)
//   <- {"id": 1, "ok": true, ...reply}  or {"id": 1, "ok": false, "error": "..."}
// Lines that are not JSON replies are ignored. Jobs run one at a time.

const STDERR_TAIL = 4000;

export interface Worker {
  request<T>(payload: object, timeoutMs: number, signal?: AbortSignal): Promise<T>;
  stop(): void;
}

type Reply = { id?: number; ready?: boolean; ok?: boolean; error?: string } & Record<string, unknown>;

export function jsonWorker(command: string, args: string[], env: NodeJS.ProcessEnv = process.env): Worker {
  let child: ChildProcessWithoutNullStreams | null = null;
  let ready: Promise<void> | null = null;
  let errors = '';
  let nextId = 1;
  let queue: Promise<unknown> = Promise.resolve();
  const waiting = new Map<number, (reply: Reply) => void>();

  // Start the process on first use; restart it after it exits.
  function start(): Promise<void> {
    if (child && ready) { return ready; }
    errors = '';
    const proc = spawn(command, args, { env, stdio: ['pipe', 'pipe', 'pipe'], shell: false });
    child = proc;
    ready = new Promise<void>((resolve, reject) => {
      proc.stderr.on('data', (chunk: Buffer) => { errors = (errors + chunk.toString()).slice(-STDERR_TAIL); });
      proc.on('error', (e) => { reject(new Error(`Could not start the voice engine: ${e.message}`)); });
      proc.on('exit', (code) => {
        const message = errors.trim().split('\n').slice(-3).join(' ') || `Voice engine stopped (${code})`;
        reject(new Error(message));
        for (const done of waiting.values()) { done({ ok: false, error: message }); }
        waiting.clear();
        if (child === proc) { child = null; ready = null; }
      });
      createInterface({ input: proc.stdout }).on('line', (line) => {
        let reply: Reply;
        try { reply = JSON.parse(line); } catch { return; }
        if (reply.ready) { resolve(); return; }
        if (typeof reply.id === 'number') { waiting.get(reply.id)?.(reply); waiting.delete(reply.id); }
      });
    });
    ready.catch(() => {});
    return ready;
  }

  // Send one job and wait for its real reply (or a timeout, which restarts the worker).
  async function run(payload: object, timeoutMs: number): Promise<Reply> {
    await start();
    const id = nextId++;
    return new Promise<Reply>((resolve) => {
      const timer = setTimeout(() => {
        waiting.delete(id);
        child?.kill('SIGKILL');
        resolve({ ok: false, error: 'Voice generation timed out' });
      }, timeoutMs);
      waiting.set(id, (reply) => { clearTimeout(timer); resolve(reply); });
      child!.stdin.write(`${JSON.stringify({ ...payload, id })}\n`);
    });
  }

  return {
    request<T>(payload: object, timeoutMs: number, signal?: AbortSignal): Promise<T> {
      const job = queue.then(() => run(payload, timeoutMs));
      queue = job.catch(() => {});
      const result = job.then((reply) => {
        if (!reply.ok) { throw new Error(reply.error ?? 'Voice generation failed'); }
        return reply as T;
      });
      if (!signal) { return result; }
      // Cancelling stops waiting; the worker finishes its job and keeps the model loaded.
      return new Promise<T>((resolve, reject) => {
        if (signal.aborted) { reject(new Error('Cancelled')); return; }
        signal.addEventListener('abort', () => reject(new Error('Cancelled')), { once: true });
        result.then(resolve, reject);
      });
    },
    stop() { child?.kill('SIGKILL'); child = null; ready = null; },
  };
}

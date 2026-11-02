import { test } from 'node:test';
import assert from 'node:assert/strict';
import { providerArgs, readResult, runProcess, validRequest } from '../server/agents.ts';

test('Codex is invoked read-only with a schema and a stdin prompt', () => {
  const args = providerArgs('codex', '/tmp/schema.json', '/tmp/result.json');
  assert.ok(args.includes('read-only'));
  assert.ok(args.includes('--output-schema'));
  assert.equal(args.at(-1), '-');
  assert.ok(!args.includes('--dangerously-bypass-approvals-and-sandbox'));
});

test('Claude has no drawing-generation tools enabled', () => {
  const args = providerArgs('claude', '/tmp/schema.json', '/tmp/result.json');
  assert.equal(args[args.indexOf('--tools') + 1], '');
  assert.ok(args.includes('--strict-mcp-config'));
});

test('extracts Claude structured output and rejects failed results', () => {
  assert.deepEqual(readResult('claude', '{"structured_output":{"name":"Server"}}'), { name: 'Server' });
  assert.throws(() => readResult('claude', '{"is_error":true,"result":"Please sign in"}'), /Please sign in/);
  assert.throws(() => readResult('claude', '{"result":"No drawing"}'), /structured/);
  assert.deepEqual(readResult('codex', '{"name":"Server"}'), { name: 'Server' });
});

test('request validation rejects command names, blank prompts, and oversized prompts', () => {
  assert.throws(() => validRequest({ provider: 'sh', prompt: 'hi' }));
  assert.throws(() => validRequest({ provider: 'codex', prompt: ' ' }));
  assert.throws(() => validRequest({ provider: 'claude', prompt: 'x'.repeat(8001) }));
  assert.deepEqual(validRequest({ provider: 'codex', prompt: ' Server ' }), { provider: 'codex', prompt: 'Server' });
});

test('process runner passes stdin literally without a shell', async () => {
  const result = await runProcess(process.execPath, ['-e', 'process.stdin.pipe(process.stdout)'], '$(echo unsafe)', {});
  assert.equal(result, '$(echo unsafe)');
});

test('process runner reports exit failures and cancellation', async () => {
  await assert.rejects(runProcess(process.execPath, ['-e', 'process.stderr.write("failed"); process.exit(2)'], '', {}), /failed/);
  const abort = new AbortController();
  const running = runProcess(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], '', { signal: abort.signal });
  abort.abort();
  await assert.rejects(running, /cancel/i);
});

test('agent service errors expose the message rather than response metadata', async () => {
  await assert.rejects(runProcess(process.execPath, ['-e',
    'console.log(JSON.stringify({is_error:true,result:"Usage limit reached",session_id:"private"})); process.exit(1)'], '', {}),
    (error: Error) => error.message === 'Usage limit reached');
});

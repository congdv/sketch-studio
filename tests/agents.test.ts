import { test } from 'node:test';
import { sketchSchema } from '../server/schema.ts';
import assert from 'node:assert/strict';
import { Job, providerArgs, readResult, runProcess, validRequest, validScriptRequest, validSketchRequest } from '../server/agents.ts';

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

test('script and sketch jobs use their own schemas', () => {
  const script = providerArgs('claude', '/tmp/s', '/tmp/r', Job.Script);
  assert.ok(script[script.indexOf('--json-schema') + 1].includes('"narration"'));
  assert.ok(!script[script.indexOf('--json-schema') + 1].includes('"elements"'));
  const sketch = providerArgs('claude', '/tmp/s', '/tmp/r', Job.Sketch);
  assert.ok(sketch[sketch.indexOf('--json-schema') + 1].includes('"elements"'));
  assert.ok(!sketch[sketch.indexOf('--json-schema') + 1].includes('"narration"'));
});

test('script requests validate provider, prompt, and an optional draft script', () => {
  assert.deepEqual(validScriptRequest({ provider: 'claude', prompt: ' DNS ' }), { provider: 'claude', prompt: 'DNS' });
  const draft = { name: 'DNS', scenes: [{ title: 'a', caption: 'b', narration: 'c', duration: 8 }] };
  assert.deepEqual(validScriptRequest({ provider: 'codex', prompt: 'shorter', script: draft }).script, draft);
  assert.throws(() => validScriptRequest({ provider: 'sh', prompt: 'x' }));
  assert.throws(() => validScriptRequest({ provider: 'codex', prompt: '' }));
  assert.throws(() => validSketchRequest({ provider: 'codex' }));
  assert.equal(validSketchRequest({ provider: 'codex', script: draft }).script.scenes.length, 1);
});

test('sketch schema offers only the library components by name', () => {
  const withLib = JSON.stringify(sketchSchema(['Poppy', 'Server']));
  assert.ok(withLib.includes('"Poppy"') && withLib.includes('"component"'));
  assert.ok(!JSON.stringify(sketchSchema([])).includes('"component"'));
  const draft = { name: 'DNS', scenes: [{ title: 'a', caption: 'b', narration: 'c', duration: 8 }] };
  const lib = [{ id: 'p', name: 'Poppy', size: [200, 200], elements: [] }];
  assert.equal(validSketchRequest({ provider: 'codex', script: draft, components: lib }).components.length, 1);
  assert.throws(() => validSketchRequest({ provider: 'codex', script: draft, components: [{ name: 1 }] }));
});

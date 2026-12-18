import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentExport, parseKit, publishTime } from '../src/engine/uploadKit.ts';

const KIT = `# YouTube Upload Kit

## Title

\`\`\`text
Canada’s Constitution: How? 🇨🇦📜
\`\`\`

## Description

\`\`\`text
Canada’s Constitution: How? 🇨🇦📜
#shorts
\`\`\`

## Tags

\`\`\`
Canada constitution, Canadian Charter of Rights and Freedoms,  Canadian government
\`\`\`

## Pinned Comment

\`\`\`text
Which part surprised you most?
\`\`\`
`;

test('reads title, description and tags from upload.md', () => {
  const kit = parseKit(KIT);
  assert.equal(kit.title, 'Canada’s Constitution: How? 🇨🇦📜');
  assert.equal(kit.description, 'Canada’s Constitution: How? 🇨🇦📜\n#shorts');
  assert.deepEqual(kit.tags, ['Canada constitution', 'Canadian Charter of Rights and Freedoms', 'Canadian government']);
});

test('names the missing sections', () => {
  assert.throws(() => parseKit('## Title\n\n```text\nHi\n```\n'), /Description, Tags/);
});

test('rejects titles YouTube refuses', () => {
  const long = KIT.replace('Canada’s Constitution: How? 🇨🇦📜\n```\n\n## Description', `${'x'.repeat(101)}\n\`\`\`\n\n## Description`);
  assert.throws(() => parseKit(long), /100/);
  assert.throws(() => parseKit(KIT.replace('How?', '<How>')), /< or >/);
});

const NOW = new Date(2026, 10, 28, 12, 0);

test('schedule time is local unless it has an offset', () => {
  assert.equal(publishTime('2026-12-05 09:00', NOW).getTime(), new Date(2026, 11, 5, 9, 0).getTime());
  assert.equal(publishTime('2026-12-05T14:00Z', NOW).toISOString(), '2026-12-05T14:00:00.000Z');
  assert.equal(publishTime('2026-12-05T09:00-05:00', NOW).toISOString(), '2026-12-05T14:00:00.000Z');
});

test('schedule time must be real, well formed and ahead', () => {
  assert.throws(() => publishTime('2026-02-30 09:00', NOW), /not a real date/);
  assert.throws(() => publishTime('next friday', NOW), /YYYY-MM-DD HH:MM/);
  assert.throws(() => publishTime('2026-11-28 12:05', NOW), /at least 15 minutes/);
});

test('current export is the newest complete one for the project', () => {
  const exports = [
    { name: 'a', projectId: 'p1', status: 'complete', mtimeMs: 100 },
    { name: 'b', projectId: 'p1', status: 'complete', mtimeMs: 300 },
    { name: 'c', projectId: 'p1', status: 'failed', mtimeMs: 400 },
    { name: 'd', projectId: 'p2', status: 'complete', mtimeMs: 500 },
  ];
  assert.equal(currentExport(exports, 'p1')?.name, 'b');
  assert.equal(currentExport(exports, 'p3'), undefined);
});

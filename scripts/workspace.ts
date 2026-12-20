import { appendFileSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { workspaceText } from '../src/engine/workspace.ts';
import { installSkills } from './skills.ts';

const app = resolve(import.meta.dirname, '..');
const managed = '// Sketch Studio workspace launcher';
const ignores = [
  '/.sketch-studio/', '/studio-data/', '/.studio-media/', '/.agents/skills/', '/.claude/skills/',
  '/AGENTS.md', '/CLAUDE.md',
];

function fileInfo(path: string) {
  return lstatSync(path, { throwIfNoEntry: false });
}

function ignorePrivateFiles(root: string) {
  const file = join(root, '.gitignore');
  const info = fileInfo(file);
  if (info && !info.isFile()) { throw new Error('Cannot append to a linked or non-file .gitignore.'); }
  const original = info ? readFileSync(file, 'utf8') : '';
  const lines = new Set(original.split(/\r?\n/));
  const missing = ignores.filter(rule => !lines.has(rule));
  if (missing.length) {
    appendFileSync(file, '\n# Sketch Studio local workspace\n' + missing.join('\n') + '\n');
  }
}

// Pin paths to this folder, even when the launcher is invoked from another directory.
function launcher() {
  return `${managed}
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
const cli = new URL(${JSON.stringify(new URL('./studio.ts', import.meta.url).href)});
if (!existsSync(cli)) {
  throw new Error('Studio moved. Run npm run studio -- init with this folder again from the new installation.');
}
process.env.STUDIO_WORKSPACE = fileURLToPath(new URL('../', import.meta.url));
delete process.env.STUDIO_MEDIA_DIR;
process.chdir(fileURLToPath(new URL('../', cli)));
const { runStudio } = await import(cli.href);
await runStudio();
`;
}

export function initWorkspace(root: string) {
  if (root === app) { throw new Error('This is the Studio installation. Choose a separate workspace folder.'); }
  mkdirSync(root, { recursive: true });
  const control = join(root, '.sketch-studio');
  const entry = join(control, 'run.mjs');
  for (const name of ['.sketch-studio', 'studio-data', '.studio-media']) {
    const info = fileInfo(join(root, name));
    if (info && !info.isDirectory()) { throw new Error(`Expected a directory, not a link or file: ${name}`); }
  }
  if (fileInfo(control) && (!fileInfo(entry)?.isFile() || !readFileSync(entry, 'utf8').startsWith(managed))) {
    throw new Error('Existing .sketch-studio directory is not managed by Studio.');
  }
  ignorePrivateFiles(root);
  mkdirSync(control, { recursive: true });
  writeFileSync(entry, launcher());
  for (const name of ['agent-workflow.md', 'chat-prompt.md']) {
    const dest = join(control, name);
    if (fileInfo(dest)?.isSymbolicLink()) { throw new Error(`Refusing to replace linked ${name}`); }
    const guide = readFileSync(join(app, 'docs', name), 'utf8');
    writeFileSync(dest, workspaceText(guide));
  }
  for (const name of ['AGENTS.md', 'CLAUDE.md']) {
    const path = join(root, name);
    if (!fileInfo(path)) {
      writeFileSync(path, 'For video work read .sketch-studio/agent-workflow.md. Use node .sketch-studio/run.mjs from this folder.\n', { flag: 'wx' });
    }
  }
  const result = installSkills(root, 'both', true);
  console.log(`Workspace: ${root}\nSkills: ${result.changed} installed or updated, ${result.current} current, ${result.preserved} preserved.`);
  console.log('Open this folder in Codex or Claude Code. Start the editor with node .sketch-studio/run.mjs dev');
}

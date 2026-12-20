import { workspaceText } from '../src/engine/workspace.ts';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const names = ['make-video', 'review-video', 'publish-video', 'video-retro'];
const targets = { codex: '.agents', claude: '.claude' };

function stat(path: string) {
  return lstatSync(path, { throwIfNoEntry: false });
}

// Never follow links into a personal skill collection, even on a parent folder.
function ensureFolder(path: string) {
  const entry = stat(path);
  if (entry) { return entry.isDirectory(); }
  mkdirSync(path);
  return true;
}

function digest(text: string) {
  return createHash('sha256').update(text).digest('hex');
}

function installOne(dir: string, name: string, external: boolean) {
  const folder = join(dir, name);
  const file = join(folder, 'SKILL.md');
  const marker = join(folder, '.studio-sha256');
  const template = readFileSync(new URL(`../skills/${name}/SKILL.md`, import.meta.url), 'utf8');
  const source = external ? workspaceText(template) : template;
  if (stat(folder)) {
    if (!stat(folder)?.isDirectory() || !stat(file)?.isFile() || !stat(marker)?.isFile()) { return 'preserved'; }
    const current = readFileSync(file, 'utf8');
    if (digest(current) !== readFileSync(marker, 'utf8')) { return 'preserved'; }
    if (current === source) { return 'current'; }
  } else {
    mkdirSync(folder);
  }
  for (const [path, text] of [[file, source], [marker, digest(source)]]) {
    const temp = path + '.' + crypto.randomUUID() + '.tmp';
    writeFileSync(temp, text, { flag: 'wx' });
    renameSync(temp, path);
  }
  return 'changed';
}

export function installSkills(root: string, target = 'both', external = false) {
  if (target !== 'both' && !Object.hasOwn(targets, target)) {
    throw new Error('Usage: npm run skills -- [codex | claude | both]');
  }
  const result = { changed: 0, current: 0, preserved: 0 };
  for (const [agent, folder] of Object.entries(targets)) {
    if (target !== 'both' && target !== agent) { continue; }
    const base = join(root, folder);
    const dir = join(base, 'skills');
    if (!ensureFolder(base) || !ensureFolder(dir)) {
      result.preserved += names.length;
      continue;
    }
    for (const name of names) { result[installOne(dir, name, external)]++; }
  }
  return result;
}

export function setupSkills(target?: string) {
  const { changed, current, preserved } = installSkills(process.cwd(), target);
  console.log(`Studio skills: ${changed} installed or updated, ${current} current, ${preserved} custom or linked locations preserved.`);
  if (changed) { console.log('Reopen your assistant in this folder to discover the skills.'); }
}

if (import.meta.main) {
  try {
    if (process.argv.length > 3) { throw new Error('Choose one target: codex, claude or both.'); }
    setupSkills(process.argv[2]);
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}

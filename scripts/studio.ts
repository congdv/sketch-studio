// Sketch Studio from the command line, for agents and people:
//   npm run studio -- <command> [project] [options]
// Reads studio-data/ directly. `create` and `voice` write projects, and the open Studio page
// picks that up by itself (live sync).

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { workspaceText } from '../src/engine/workspace.ts';
import { workspaceRoot } from '../server/workspace.ts';
import { initWorkspace } from './workspace.ts';
import { parseArgs } from 'node:util';
import { parseChatDraft } from '../src/engine/lesson.ts';
import { Collection, DATA_DIR, itemFile, readStudio, writeItem } from '../server/storage/files.ts';
import { exportProject } from '../server/media/validate.ts';
import { readAudio } from '../server/media/audio.ts';
import { MEDIA_ROOT } from '../server/media/process.ts';
import { measureText, renderPng } from '../server/media/render.ts';
import { parseComponent } from '../src/engine/components.ts';
import { projectIssues } from '../src/engine/check.ts';
import { compileTimeline, sceneDuration } from '../src/engine/timeline.ts';
import { thumbnailSvg } from '../src/engine/thumbnail.ts';
import { toSrt } from '../src/engine/subtitles.ts';
import { fileSlug } from '../src/engine/filename.ts';
import type { DrawingComponent, Project } from '../src/engine/types.ts';
import { runVoice } from './voice.ts';
import { previewHeight } from '../src/engine/format.ts';

const HELP = `Sketch Studio CLI

  npm run studio -- init <folder>                 prepare a separate video workspace with local skills
  npm run studio -- dev                           start Studio for this workspace
  npm run studio -- schema                        show the saved project types for detailed edits
  npm run studio -- validate <file.json>          check a native project file without saving it
  npm run studio -- create <file.json>            save a chat draft as a new project and print its id
  npm run studio -- projects                       list projects
  npm run studio -- scenes <project>               scenes: length, shapes, narration, CC, voice
  npm run studio -- components                     library components to reuse (name, size)
  npm run studio -- check <project>                problems: file errors, off-page, under caption, timing
  npm run studio -- frame <project> [options]      render PNG frames to look at
      --scene <n|all>   scene number (default 1) or every scene
      --at <seconds>    time inside the scene (default: its end, fully drawn)
      --width <px>      image width (default 540; height follows the video's aspect)
      --out <path>      file, or folder for --scene all (default .studio-media/frames/)
  npm run studio -- thumbnail <project> [options]  YouTube thumbnail PNG: Short 1080×1920, long video 1280×720
      --title <text>    big title; "|" forces a line break
      --scene <n>       scene to show (default 1)
      --at <seconds>    moment in the scene (default: its end)
      --focus x,y,w,h   page region to show, in project pixels (default: whole page)
      --out <file>      default .studio-media/publishing/<project>/thumbnail.png
  npm run studio -- srt <project> [--out <file>]   captions file for YouTube (default .../publishing/<project>/captions.srt)
  npm run studio -- voice <project> [--scene <n>]  narrate with your cloned voice (Studio must be running)
      --url <url>       Studio address (default http://localhost:5173)

<project> is a project id or part of its name.`;

const MS_PER_SECOND = 1000;
const DEFAULT_WIDTH = 540;
const FRAMES_DIR = join(MEDIA_ROOT, 'frames');
const PUBLISH_DIR = join(MEDIA_ROOT, 'publishing');
// Largest thumbnail the YouTube phone app accepts.
const PHONE_THUMB_BYTES = 2 * 1024 * 1024;
const secs = (ms: number) => `${(ms / MS_PER_SECOND).toFixed(1)}s`;

class UsageError extends Error {}

async function load(): Promise<{ projects: Project[]; components: DrawingComponent[] }> {
  const data = await readStudio();
  const components = data.components.flatMap((c) => { try { return [parseComponent(c)]; } catch { return []; } });
  return { projects: data.projects as Project[], components };
}

// A project by id, or by a unique part of its name.
export function findProject(projects: Project[], query: string | undefined): Project {
  if (!query) { throw new UsageError('Name a project (id or part of its name). See: npm run studio -- projects'); }
  const exact = projects.find((p) => p.id === query);
  if (exact) { return exact; }
  const matches = projects.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
  if (matches.length === 1) { return matches[0]; }
  if (!matches.length) { throw new UsageError(`No project matches "${query}"`); }
  throw new UsageError(`"${query}" matches ${matches.length} projects:\n${matches.map((p) => `  ${p.id}  ${p.name}`).join('\n')}`);
}

function listProjects(projects: Project[]) {
  for (const p of projects) {
    const total = p.scenes.reduce((sum, s) => sum + sceneDuration(s), 0);
    console.log(`${p.id}  ${p.name}  · ${p.scenes.length} scenes · ${secs(total)}`);
  }
}

function listScenes(p: Project) {
  console.log(`${p.name} (${p.id}) · canvas ${p.size.join('×')}`);
  p.scenes.forEach((s, i) => {
    const words = (s.narration ?? '').trim().split(/\s+/).filter(Boolean).length;
    const parts = [`${secs(sceneDuration(s))}`, `${s.elements.length} shapes`, `${words} words`,
      `${s.subtitles?.length ?? 0} CC lines`, s.audio ? `voice ${secs(s.audio.duration)}` : 'no voice'];
    if (s.inherit) { parts.push('keeps last scene drawing'); }
    console.log(`${i + 1}. ${s.title || s.caption || 'Untitled'}  · ${parts.join(' · ')}`);
  });
}

function listComponents(components: DrawingComponent[]) {
  for (const c of components) { console.log(`${c.name}  · ${c.size.map(Math.round).join("×")} · ${c.elements.length} parts · id ${c.id}`); }
}

// Exit code 1 when anything needs fixing, so agents can loop until clean.
async function check(p: Project, components: DrawingComponent[]): Promise<number> {
  try { exportProject(p); }
  catch (e) { console.log(`✖ ${p.id}.json can't be used: ${(e as Error).message}`); return 1; }

  const issues = projectIssues(p, components, measureText)
    .map((i) => `${i.scene ? `scene ${i.scene}` : 'video'}${i.shape ? `, shape ${i.shape}` : ''}: ${i.message}`);
  for (const [i, s] of p.scenes.entries()) {
    if (!s.audio) { continue; }
    await readAudio(s.audio.id).catch(() => issues.push(`scene ${i + 1}: narration audio file is missing`));
  }
  if (!issues.length) { console.log(`✓ ${p.name}: no problems found`); return 0; }
  for (const line of issues) { console.log(`• ${line}`); }
  console.log(`${issues.length} problem${issues.length === 1 ? '' : 's'} in ${p.name}`);
  return 1;
}

async function frames(p: Project, options: { scene?: string; at?: string; width?: string; out?: string }) {
  const timeline = compileTimeline(p);
  const width = Number(options.width ?? DEFAULT_WIDTH);
  if (!Number.isFinite(width) || width < 100 || width > 2160) { throw new UsageError('--width must be 100–2160'); }
  const height = previewHeight(p.size, width);
  const all = options.scene === 'all';
  const numbers = all ? p.scenes.map((_, i) => i + 1) : [Number(options.scene ?? 1)];
  if (numbers.some((n) => !Number.isInteger(n) || n < 1 || n > p.scenes.length)) {
    throw new UsageError(`--scene must be 1–${p.scenes.length} or all`);
  }

  const folder = resolve(workspaceRoot, all && options.out ? options.out : FRAMES_DIR);
  await mkdir(folder, { recursive: true });
  for (const n of numbers) {
    const entry = timeline.scenes[n - 1];
    // Default: the last moment of the scene, when everything is drawn.
    const at = options.at === undefined ? entry.duration - 1 : Math.min(entry.duration, Number(options.at) * MS_PER_SECOND);
    if (!Number.isFinite(at) || at < 0) { throw new UsageError('--at must be seconds inside the scene'); }
    const png = await renderPng(timeline.frame(entry.offset + at, width, height));
    const name = `${p.id}-scene${n}${options.at === undefined ? '' : `-${options.at}s`}.png`;
    const file = !all && options.out ? resolve(workspaceRoot, options.out) : join(folder, name);
    await writeFile(file, png);
    console.log(file);
  }
}

// Where publishing files for a project go unless --out says otherwise.
async function publishPath(p: Project, file: string, out?: string): Promise<string> {
  const path = resolve(workspaceRoot, out ?? join(PUBLISH_DIR, fileSlug(p.name), file));
  await mkdir(dirname(path), { recursive: true });
  return path;
}

// "120,300,500,400" -> a page region inside the project.
function parseFocus(p: Project, value: string | undefined) {
  if (value === undefined) { return undefined; }
  const [x, y, w, h] = value.split(',').map(Number);
  const inside = [x, y, w, h].every(Number.isFinite) && x >= 0 && y >= 0 && w > 0 && h > 0
    && x + w <= p.size[0] && y + h <= p.size[1];
  if (!inside) { throw new UsageError(`--focus must be x,y,w,h inside the ${p.size.join('×')} page`); }
  return { x, y, w, h };
}

async function thumbnail(p: Project, options: { title?: string; scene?: string; at?: string; focus?: string; out?: string }) {
  if (!options.title?.trim()) { throw new UsageError('--title is required'); }
  const scene = Number(options.scene ?? 1);
  if (!Number.isInteger(scene) || scene < 1 || scene > p.scenes.length) { throw new UsageError(`--scene must be 1–${p.scenes.length}`); }
  const at = options.at === undefined ? Infinity : Number(options.at) * MS_PER_SECOND;
  if (Number.isNaN(at) || at < 0) { throw new UsageError('--at must be seconds inside the scene'); }

  const focus = parseFocus(p, options.focus);
  const png = await renderPng(thumbnailSvg(p, { scene: scene - 1, at, title: options.title, focus }, measureText));
  const file = await publishPath(p, 'thumbnail.png', options.out);
  await writeFile(file, png);
  console.log(file);
  if (png.length > PHONE_THUMB_BYTES) { console.log('Over 2 MB: upload it from YouTube Studio on a computer, not the phone app.'); }
}

async function srt(p: Project, options: { out?: string }) {
  const text = toSrt(p);
  if (!text) { throw new UsageError(`${p.name} has no CC lines. Run voice first.`); }
  const file = await publishPath(p, 'captions.srt', options.out);
  await writeFile(file, text);
  console.log(file);
}

async function main(argv: string[]): Promise<number> {
  const { positionals, values } = parseArgs({ args: argv, allowPositionals: true, options: {
    scene: { type: 'string' }, at: { type: 'string' }, title: { type: 'string' }, focus: { type: 'string' }, width: { type: 'string' }, out: { type: 'string' }, url: { type: 'string' },
  } });
  const [command, query] = positionals;
  const help = process.env.STUDIO_WORKSPACE ? workspaceText(HELP) : HELP;
  if (!command || command === 'help') { console.log(help); return 0; }

  if (command === 'schema') {
    console.log(await readFile(new URL('../src/engine/types.ts', import.meta.url), 'utf8'));
    return 0;
  }
  if (command === 'validate') {
    if (!query) { throw new UsageError('Provide a saved project JSON file.'); }
    const project = JSON.parse(await readFile(resolve(workspaceRoot, query), 'utf8')) as Project;
    exportProject(project);
    if (!project.id || typeof project.id !== 'string') { throw new UsageError('Project ID required'); }
    itemFile(DATA_DIR, Collection.Projects, project.id);
    console.log(`Valid project: ${project.id}`);
    return 0;
  }

  if (command === 'init') {
    if (!query || positionals.length !== 2) { throw new UsageError('Provide one workspace folder. Quote paths with spaces.'); }
    initWorkspace(resolve(workspaceRoot, query));
    return 0;
  }
  if (command === 'dev') {
    const { createServer } = await import('vite');
    const server = await createServer();
    await server.listen();
    console.log('Workspace:', workspaceRoot);
    server.printUrls();
    return 0;
  }

  const { projects, components } = await load();
  switch (command) {
    case 'create': {
      if (!query) { throw new UsageError('Provide a JSON draft file. See the chat prompt guide.'); }
      const project = parseChatDraft(await readFile(resolve(workspaceRoot, query), 'utf8'), components);
      exportProject(project);
      await writeItem(DATA_DIR, Collection.Projects, project.id, project);
      console.log(project.id);
      return 0;
    }
    case 'projects': listProjects(projects); return 0;
    case 'components': listComponents(components); return 0;
    case 'scenes': listScenes(findProject(projects, query)); return 0;
    case 'check': return check(findProject(projects, query), components);
    case 'frame': await frames(findProject(projects, query), values); return 0;
    case 'thumbnail': await thumbnail(findProject(projects, query), values); return 0;
    case 'srt': await srt(findProject(projects, query), values); return 0;
    case 'voice': return runVoice(findProject(projects, query).id, values);
    default: throw new UsageError(`Unknown command "${command}"\n\n${help}`);
  }
}

export async function runStudio() {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (e) {
    console.error(e instanceof UsageError ? e.message : `Error: ${(e as Error).message}`);
    process.exitCode = 2;
  }
}

if (import.meta.main) { await runStudio(); }

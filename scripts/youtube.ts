// `npm run studio -- youtube-login` and `upload`: schedule a publish-video kit on YouTube.
//
//   .studio-media/publishing/<slug>/
//     upload.md     title, description, tags   ─┐
//     <slug>.mp4    the current export           ├─> private video, public at --at
//     thumbnail.png optional                     │
//     captions.srt  optional                    ─┘
//
// The video always goes up first; thumbnail and captions are extras, so their
// failures are reported but don't undo the upload.

import { execFile } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { DATA_DIR, itemFile, Collection } from '../server/storage/files.ts';
import { videoBody, youtubeApi } from '../server/youtube/api.ts';
import { accessToken, oauthClient, readToken, signIn } from '../server/youtube/oauth.ts';
import { MEDIA_ROOT } from '../server/media/process.ts';
import { currentExport, parseKit, publishTime, type ExportRecord } from '../src/engine/uploadKit.ts';
import { fileSlug } from '../src/engine/filename.ts';
import type { Project } from '../src/engine/types.ts';

const ENV_FILE = '.env.local';
const EXPORTS_DIR = join(MEDIA_ROOT, 'exports');
const DEFAULT_LANGUAGE = 'en';
// YouTube rejects thumbnails over 2 MB.
const THUMB_MAX_BYTES = 2 * 1024 * 1024;
// What the kit asks for that the API can't do.
const MANUAL_STEPS = ['pin the comment', 'link the Related Short', 'add to the master playlist', 'set the video location'];

export const UploadMode = { Upload: 'upload', DryRun: 'dry-run' } as const;
export type UploadMode = typeof UploadMode[keyof typeof UploadMode];

export const Confirm = { Ask: 'ask', Skip: 'skip' } as const;
export type Confirm = typeof Confirm[keyof typeof Confirm];

export interface UploadOptions { at?: string; lang?: string; mode: UploadMode; confirm: Confirm }

// Client id and secret live in .env.local, like the other keys.
function loadEnv() {
  try { process.loadEnvFile(ENV_FILE); } catch { /* no .env.local: oauthClient says what to set */ }
}

const exists = (path: string) => stat(path).then(() => true, () => false);

export async function runLogin(): Promise<number> {
  loadEnv();
  await signIn(oauthClient(), fetch, (url) => {
    console.log(`Opening Google sign-in. If no browser opens, visit:\n${url}`);
    execFile('open', [url], () => undefined);
  });
  console.log('✓ Signed in to YouTube');
  return 0;
}

// Every export record, with its file time (records have no timestamp).
async function readExports(): Promise<ExportRecord[]> {
  const names = (await readdir(EXPORTS_DIR).catch(() => [])).filter((n) => n.endsWith('.json'));
  return Promise.all(names.map(async (n) => {
    const path = join(EXPORTS_DIR, n);
    const record = JSON.parse(await readFile(path, 'utf8')) as { projectId: string; status: string };
    return { name: n.replace(/\.json$/, ''), projectId: record.projectId, status: record.status, mtimeMs: (await stat(path)).mtimeMs };
  }));
}

// The kit video must be the current export, made after the last project edit
// (same rule as publish-video).
async function checkFresh(p: Project, video: string) {
  const kitVideo = await stat(video).catch(() => undefined);
  if (!kitVideo) { throw new Error(`No video at ${video}. Run publish-video first.`); }

  const latest = currentExport(await readExports(), p.id);
  if (!latest) { throw new Error(`${p.name} has no complete export. Export with Make my Short.`); }
  const exported = await stat(join(EXPORTS_DIR, `${latest.name}.mp4`));
  const project = await stat(itemFile(DATA_DIR, Collection.Projects, p.id));

  if (project.mtimeMs > exported.mtimeMs) { throw new Error(`${p.name} changed after its last export. Export again with Make my Short, then rerun publish-video.`); }
  if (kitVideo.size !== exported.size) { throw new Error(`${video} is not the current export (${latest.name}.mp4). Rerun publish-video.`); }
}

async function confirmed(confirm: Confirm): Promise<boolean> {
  if (confirm === Confirm.Skip) { return true; }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question('Upload to YouTube now? [y/N] ');
  rl.close();
  return answer.trim().toLowerCase() === 'y';
}

export async function runUpload(p: Project, folder: string, options: UploadOptions): Promise<number> {
  if (!options.at) { throw new Error('--at is required, e.g. --at "2026-12-05 09:00" (your time zone)'); }
  const slug = fileSlug(p.name);
  const video = join(folder, `${slug}.mp4`);
  const thumb = join(folder, 'thumbnail.png');
  const captions = join(folder, 'captions.srt');

  // Everything that can fail locally fails before anything is sent.
  const kit = parseKit(await readFile(join(folder, 'upload.md'), 'utf8').catch(() => { throw new Error(`No upload.md in ${folder}. Run publish-video first.`); }));
  const publishAt = publishTime(options.at, new Date());
  await checkFresh(p, video);
  const language = options.lang ?? DEFAULT_LANGUAGE;
  const body = videoBody({ kit, publishAt, language });
  const hasThumb = await exists(thumb);
  const hasCaptions = await exists(captions);
  if (hasThumb && (await stat(thumb)).size > THUMB_MAX_BYTES) { throw new Error(`${thumb} is over 2 MB; YouTube will refuse it`); }

  // Plan.
  console.log(`${p.name} -> YouTube, private until ${publishAt.toLocaleString()} (${publishAt.toISOString()})`);
  console.log(`  title: ${kit.title}\n  tags: ${kit.tags.join(', ')}\n  language: ${language}`);
  console.log(`  video: ${video}\n  thumbnail: ${hasThumb ? thumb : 'none'}\n  captions: ${hasCaptions ? captions : 'none'}`);
  if (options.mode === UploadMode.DryRun) { console.log(JSON.stringify(body, null, 2)); return 0; }

  loadEnv();
  const client = oauthClient();
  const refresh = await readToken();
  if (!await confirmed(options.confirm)) { console.log('Not uploaded.'); return 1; }

  // Video first; extras after.
  const api = youtubeApi(fetch, await accessToken(fetch, client, refresh));
  const id = await api.insertVideo(body, await readFile(video));
  console.log(`✓ Uploaded: https://youtube.com/shorts/${id}`);

  let failed = 0;
  if (hasThumb) {
    await api.setThumbnail(id, await readFile(thumb)).then(() => console.log('✓ Thumbnail set'), (e: Error) => { failed++; console.log(`✖ Thumbnail: ${e.message}`); });
  }
  if (hasCaptions) {
    await api.insertCaption(id, await readFile(captions, 'utf8'), language).then(() => console.log('✓ Captions added'), (e: Error) => { failed++; console.log(`✖ Captions: ${e.message}`); });
  }

  console.log(`Check it: https://studio.youtube.com/video/${id}/edit`);
  console.log(`Still by hand in YouTube Studio: ${MANUAL_STEPS.join(', ')}.`);
  return failed ? 1 : 0;
}

// Keep these helpers dependency-free so they work before npm ci.
import { spawnSync } from 'node:child_process';
import { delimiter, dirname } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const supportedNode = Number(process.versions.node.split('.')[0]) >= 24;
export const npmCli = process.env.npm_execpath;

export function works(command: string, args: string[], timeout = 10000) {
  return spawnSync(command, args, { stdio: 'ignore', timeout }).status === 0;
}

export function checkFFmpeg() {
  try {
    const file = require('ffmpeg-static') as string | null;
    if (!file || !works(file, ['-version'])) { return false; }
    process.env.PATH = dirname(file) + delimiter + process.env.PATH;
    return true;
  } catch { return false; }
}

export const importF5 = ['-I', '-c', 'from f5_tts.api import F5TTS'];

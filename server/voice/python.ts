import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const voiceDir = resolve('.venv-f5');
export const managedPython = join(voiceDir, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
export const readyFile = join(voiceDir, '.studio-ready');

// Keep older installations working until a managed environment passes its import check.
export function voicePython(override = process.env.F5_TTS_PYTHON, exists = existsSync) {
  if (override) { return override; }
  if (exists(readyFile) && exists(managedPython)) { return managedPython; }
  const legacy = join(homedir(), 'Projects', 'f5-tts', '.venv', 'bin', 'python');
  return exists(legacy) ? legacy : '';
}

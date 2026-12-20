import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setupSkills } from './skills.ts';
import { pythonCommands, voiceChoice } from '../src/engine/setup.ts';
import { managedPython, readyFile, voiceDir } from '../server/voice/python.ts';
import { checkFFmpeg, importF5, npmCli, supportedNode, works } from './install-tools.ts';

function run(command: string, args: string[]) {
  execFileSync(command, args, { stdio: 'inherit' });
}

async function askVoice() {
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await input.question('Install optional local voice cloning? Requires Python 3.11 or 3.12 and several GB. [y/N] ');
    return /^y(es)?$/i.test(answer.trim());
  } finally { input.close(); }
}

function installVoice(override: string | undefined) {
  if (override) {
    console.log('Checking F5_TTS_PYTHON without modifying your existing environment…');
    run(override, importF5);
    return;
  }
  if (!existsSync(voiceDir)) {
    const probe = ['-c', 'import sys, venv; sys.exit(sys.version_info[:2] not in [(3,11),(3,12)])'];
    const command = pythonCommands(process.platform).find(([exe, ...args]) => works(exe, [...args, ...probe]));
    if (!command) { throw new Error('Install Python 3.11 or 3.12 with venv, then retry npm run setup -- --f5.'); }
    const [exe, ...args] = command;
    run(exe, [...args, '-m', 'venv', voiceDir]);
  }
  if (!existsSync(join(voiceDir, 'pyvenv.cfg')) || !works(managedPython, ['-I', '-c', 'import sys; assert sys.prefix != sys.base_prefix'])) {
    throw new Error('Invalid .venv-f5. Move it aside and retry setup.');
  }
  const pip = ['-I', '-m', 'pip', '--require-virtualenv', 'install'];
  const torch = ['torch==2.8.0', 'torchaudio==2.8.0'];
  if (process.platform !== 'darwin') {
    run(managedPython, [...pip, ...torch, '--index-url', 'https://download.pytorch.org/whl/cpu']);
  }
  run(managedPython, [...pip, ...torch, 'torchcodec==0.7.0', 'f5-tts==1.1.22']);
  console.log('Checking the F5-TTS import. The first check can take a minute…');
  run(managedPython, importF5);
  writeFileSync(readyFile, '');
}

async function setup() {
  const choice = voiceChoice(process.argv.slice(2), Boolean(process.stdin.isTTY));
  if (!supportedNode || !npmCli) { throw new Error('Use Node.js 24 or newer and run npm run setup.'); }
  console.log('Installing Sketch Studio and FFmpeg…');
  run(process.execPath, [npmCli, 'ci', '--include=dev']);
  if (!checkFFmpeg()) { throw new Error('FFmpeg is unavailable. Check your download access and run npm run doctor.'); }
  // Give both coding assistants a starting point without replacing local instructions.
  for (const path of ['AGENTS.md', 'CLAUDE.md']) {
    if (!existsSync(path)) {
      writeFileSync(path, 'For video creation, review or edits, read docs/agent-workflow.md and follow its instructions.\n', { flag: 'wx' });
    }
  }
  setupSkills();
  console.log('Editor ready. Create a video folder with npm run studio -- init "../My Videos", then start the editor there with node .sketch-studio/run.mjs dev');
  if (choice === 'skip' || (choice === 'ask' && !await askVoice())) { return; }
  const { loadEnv } = await import('vite');
  const env = loadEnv('development', process.cwd(), '');
  installVoice(env.F5_TTS_PYTHON);
  console.log('Local voice ready. First use downloads model weights. Restart the editor from your video folder.');
}

setup().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});

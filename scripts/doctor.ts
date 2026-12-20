import { voicePython } from '../server/voice/python.ts';
import { checkFFmpeg, importF5, npmCli, supportedNode, works } from './install-tools.ts';

function required(ok: boolean, name: string, fix: string) {
  console.log(ok ? '[OK] ' + name : '[Missing] ' + name + ' — ' + fix);
  if (!ok) { process.exitCode = 1; }
}

required(supportedNode, 'Node ' + process.version, 'Install Node.js 24 or newer.');
const installed = !!npmCli && works(process.execPath, [npmCli, 'ls', '--depth=0', '--include=dev'], 30000);
required(installed, 'Editor dependencies', 'Run npm run setup.');
required(checkFFmpeg(), 'FFmpeg', 'Allow the FFmpeg download and rerun npm run setup.');

console.log('\nOptional features (unused features can stay disabled)');
for (const name of ['codex', 'claude']) {
  console.log(works(name, ['--version']) ? '[Found] ' + name : '[Optional] Install ' + name + ' CLI and sign in for AI drawing.');
}
const env = installed ? (await import('vite')).loadEnv('development', process.cwd(), '') : process.env;
console.log(env.OPENAI_API_KEY ? '[Configured] OpenAI key (not validated)' : '[Optional] Set OPENAI_API_KEY in .env.local for cloud narration.');
const python = voicePython(env.F5_TTS_PYTHON);
console.log('Checking local voice without loading the model…');
if (python && works(python, importF5, 120000)) {
  console.log('[OK] F5-TTS imports successfully.');
} else {
  console.log(env.F5_TTS_PYTHON ? '[Optional] Check F5_TTS_PYTHON and its F5-TTS installation.' :
    '[Optional] Run npm run setup -- --f5 with Python 3.11 or 3.12 for local voice.');
}

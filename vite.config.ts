import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { agentApi } from './server/api.ts'
import { mediaApi } from './server/media/api.ts'
import { storageApi } from './server/storage/api.ts'

// Storage is served by the workspace APIs only. Keep Vite's built-in exclusions
// when adding private folders to the static file deny list.
const privateFiles = [
  '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
  '**/studio-data/**', '**/.studio-media/**', '**/.sketch-studio/**', '**/.venv-f5/**',
  '**/.agents/**', '**/.claude/**', '**/backups/**', '**/outputs/**',
];
export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'');
  if(env.OPENAI_API_KEY){process.env.OPENAI_API_KEY=env.OPENAI_API_KEY;}
  // Local cloned voice (F5-TTS): which Python to run it with, and an optional device.
  for(const key of ['F5_TTS_PYTHON','F5_DEVICE']){if(env[key]){process.env[key]=env[key];}}
  return {
    plugins: [react(), agentApi(), mediaApi(), storageApi()],
    server: {
      fs: { deny: privateFiles },
      watch: { ignored: ['**/.venv-f5/**', '**/.studio-media/**', '**/studio-data/**', '**/.sketch-studio/**'] },
    },
  };
})

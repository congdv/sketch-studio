import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { agentApi } from './server/api.ts'
import { mediaApi } from './server/media/api.ts'

// https://vite.dev/config/
export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'');
  if(env.OPENAI_API_KEY){process.env.OPENAI_API_KEY=env.OPENAI_API_KEY;}
  return {plugins:[react(),agentApi(),mediaApi()],server:{watch:{ignored:['**/.studio-media/**']}}};
})

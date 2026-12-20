import { createHash } from 'node:crypto';
import { basename, resolve } from 'node:path';

// The launcher runs from the application folder so Vite, fonts and Python stay there.
export const workspaceRoot = resolve(process.env.STUDIO_WORKSPACE || '.');
export const workspaceName = process.env.STUDIO_WORKSPACE ? basename(workspaceRoot) : undefined;
export const mediaRoot = resolve(workspaceRoot, process.env.STUDIO_MEDIA_DIR ?? '.studio-media');

// Avoid sending narration to a different workspace when several servers are running.
export const workspaceId = createHash('sha256').update(JSON.stringify([workspaceRoot, mediaRoot])).digest('hex');

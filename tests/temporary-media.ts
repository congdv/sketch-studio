import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after } from 'node:test';

// Import before the media modules, which resolve their paths at load time.
const root = mkdtempSync(join(tmpdir(), 'studio-test-media-'));
process.env.STUDIO_MEDIA_DIR = root;
after(() => rm(root, { recursive: true, force: true }));

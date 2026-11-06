import type { DrawingComponent, Project } from '../engine/types';

// Live sync: the dev server tells the page when a project or component file
// changed on disk outside the studio (see server/storage/watch.ts).
//   item: the new content, null when deleted. error: the file couldn't be used.
export type DiskUpdate =
  | { collection: 'projects'; id: string; item?: Project | null; error?: string }
  | { collection: 'components'; id: string; item?: DrawingComponent | null; error?: string };

const DISK_EVENT = 'studio:disk';

export function onDiskChange(handler: (update: DiskUpdate) => void): () => void {
  const hot = import.meta.hot;
  if (!hot) { return () => {}; }
  hot.on(DISK_EVENT, handler);
  return () => hot.off(DISK_EVENT, handler);
}

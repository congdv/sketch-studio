import { parseComponent } from '../engine/components';
import type { DrawingComponent } from '../engine/types';

const STORAGE_KEY = 'sketch-studio-components-v1';

export function loadComponents(): DrawingComponent[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(data)) { return []; }
    const list = data.flatMap((value) => {
      try { return [parseComponent(value)]; } catch { return []; }
    });
    return list;
  } catch { return []; }
}

export function saveComponents(list: DrawingComponent[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

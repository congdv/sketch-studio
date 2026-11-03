// Undo/redo history of whole states (e.g. one project).
// Changes within MERGE_MS of the previous one count as one step, so a drag
// or a burst of typing undoes in one go.

const MERGE_MS = 600;
const LIMIT = 100;

export interface History<T> { past: T[]; future: T[]; lastAt: number }

export function emptyHistory<T>(): History<T> {
  return { past: [], future: [], lastAt: -Infinity };
}

// Remember `previous` before a change made at time `now` (ms).
export function record<T>(h: History<T>, previous: T, now: number): History<T> {
  const merged = now - h.lastAt < MERGE_MS && h.past.length > 0;
  const past = merged ? h.past : [...h.past, previous].slice(-LIMIT);
  return { past, future: [], lastAt: now };
}

export function undo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  if (!h.past.length) { return null; }
  const value = h.past[h.past.length - 1];
  return { value, history: { past: h.past.slice(0, -1), future: [current, ...h.future], lastAt: -Infinity } };
}

export function redo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  if (!h.future.length) { return null; }
  const [value, ...future] = h.future;
  return { value, history: { past: [...h.past, current], future, lastAt: -Infinity } };
}

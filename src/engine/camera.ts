import type { CameraKey } from './types.ts';

// Scene camera: zoom into a detail or pan across the page.
// Each key is a view at a scene time: centre (x, y) on the page and zoom (1 = whole page).
// Before the first key the camera holds it; between keys it eases; after the last it holds.
//   keys: 0s whole page ──▶ 2s zoom 2 on the map ──▶ 4s pan to the river
// Zoom is 1 or more and the view never leaves the page, so nothing past the paper shows.

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 6;
const MAX_KEYS = 20;
const MAX_MS = 180000;
const MAX_COORD = 10000;

export interface CameraView { x: number; y: number; zoom: number }

const ease = (u: number) => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

// Keep the view inside the page: at zoom z it shows size / z.
function clampView(v: CameraView, [w, h]: [number, number]): CameraView {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.zoom));
  const hw = w / zoom / 2;
  const hh = h / zoom / 2;
  return { x: Math.max(hw, Math.min(w - hw, v.x)), y: Math.max(hh, Math.min(h - hh, v.y)), zoom };
}

export function cameraAt(keys: CameraKey[] | undefined, time: number, size: [number, number]): CameraView {
  if (!keys?.length) { return { x: size[0] / 2, y: size[1] / 2, zoom: 1 }; }
  const sorted = [...keys].sort((a, b) => a.at - b.at);
  const next = sorted.findIndex((k) => k.at > time);
  if (next === 0) { return clampView(sorted[0], size); }
  if (next === -1) { return clampView(sorted[sorted.length - 1], size); }

  // Ease between the two keys around `time`, each kept on the page first.
  const a = clampView(sorted[next - 1], size);
  const b = clampView(sorted[next], size);
  const u = ease((time - sorted[next - 1].at) / (sorted[next].at - sorted[next - 1].at));
  return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), zoom: lerp(a.zoom, b.zoom, u) };
}

// SVG transform that puts the view's centre in the middle of the page at its zoom.
export function cameraTransform(v: CameraView, [w, h]: [number, number]): string {
  return `translate(${w / 2} ${h / 2}) scale(${v.zoom}) translate(${-v.x} ${-v.y})`;
}

export function parseCamera(value: unknown): CameraKey[] | undefined {
  if (value === undefined) { return undefined; }
  if (!Array.isArray(value) || value.length > MAX_KEYS) { throw new Error(`Camera must be a list of up to ${MAX_KEYS} views`); }
  return value.map((k: CameraKey) => {
    if (!k || ![k.at, k.x, k.y, k.zoom].every(Number.isFinite)) { throw new Error('Camera views need numbers: at, x, y, zoom'); }
    if (k.at < 0 || k.at > MAX_MS || Math.abs(k.x) > MAX_COORD || Math.abs(k.y) > MAX_COORD) { throw new Error('Camera view is out of range'); }
    if (k.zoom < MIN_ZOOM || k.zoom > MAX_ZOOM) { throw new Error(`Camera zoom must be ${MIN_ZOOM}–${MAX_ZOOM}`); }
    return { at: k.at, x: k.x, y: k.y, zoom: k.zoom };
  });
}

const NEXT_VIEW_MS = 2000;
const FIRST_ZOOM = 2;

// Camera with one more view: the first time, whole page then a 2× zoom on the
// centre; after that a copy of the last view, 2 s later (kept inside the scene).
export function addCameraKey(keys: CameraKey[] | undefined, sceneMs: number, size: [number, number]): CameraKey[] {
  const [w, h] = size;
  if (!keys?.length) {
    return [{ at: 0, x: w / 2, y: h / 2, zoom: 1 }, { at: Math.min(NEXT_VIEW_MS, sceneMs), x: w / 2, y: h / 2, zoom: FIRST_ZOOM }];
  }
  const last = [...keys].sort((a, b) => a.at - b.at)[keys.length - 1];
  return [...keys, { ...last, at: Math.min(sceneMs, last.at + NEXT_VIEW_MS) }];
}

// A view kept on the page, ready to store (pan drags can run past the edge).
export function fitCameraKey(key: CameraKey, size: [number, number]): CameraKey {
  return { ...key, ...clampView(key, size) };
}

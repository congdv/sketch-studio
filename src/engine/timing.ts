const DRAW_MS = 800;
const PAUSE_MS = 250;
const DRAW_FRACTION = 0.65;
const DEFAULT_HOLD = 1800;

export function animationTiming(duration: number | undefined, steps: number) {
  const draw = duration && steps ? Math.min(DRAW_MS, duration * DRAW_FRACTION / steps) : DRAW_MS;
  return { draw, pause: Math.min(PAUSE_MS, draw * 0.3) };
}

export function remainingTime(scene: { duration?: number; hold?: number }, elapsed: number): number {
  return scene.duration === undefined ? scene.hold ?? DEFAULT_HOLD : Math.max(0, scene.duration - elapsed);
}

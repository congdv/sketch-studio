// Where playback starts for a scene: the playhead when it sits inside the
// scene, otherwise the scene's start. A playhead in the last 50 ms counts as
// finished, so pressing play again replays the scene instead of ending at once.
const END_SLACK_MS = 50;

export function playStart(scene: { offset: number; duration: number }, playhead: number): number {
  const end = scene.offset + scene.duration;
  if (playhead >= scene.offset && playhead < end - END_SLACK_MS) { return playhead; }
  return scene.offset;
}

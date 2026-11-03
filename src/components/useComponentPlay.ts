import { useEffect, useRef, useState, type RefObject } from 'react';
import { componentPreview } from '../engine/preview';
import type { Stage } from '../engine/stage';
import type { DrawingComponent } from '../engine/types';

// Play a whole component on the editor stage, then return to the editable drawing.
export function useComponentPlay(stage: RefObject<Stage | null>) {
  const [playing, setPlaying] = useState(false);
  const frame = useRef(0);

  function stop() {
    cancelAnimationFrame(frame.current);
    setPlaying(false);
    stage.current?.show(0, false);
  }

  function play(c: DrawingComponent) {
    cancelAnimationFrame(frame.current);
    const { timeline, duration } = componentPreview(c);
    const began = performance.now();
    setPlaying(true);

    const tick = (now: number) => {
      const t = Math.min(duration, now - began);
      stage.current?.showFrame(timeline.frame(t));
      if (t >= duration) { stop(); return; }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }

  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return { playing, play, stop };
}

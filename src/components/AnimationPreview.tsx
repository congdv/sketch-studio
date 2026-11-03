import { useEffect, useRef, useState } from 'react';
import type { ElementAnimation, SceneElement } from '../engine/types';
import { previewTimeline } from '../engine/preview';

interface Props { element: SceneElement; animation: ElementAnimation }

export function AnimationPreview({ element, animation }: Props) {
  const [loop, setLoop] = useState(true);
  const [run, setRun] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const { timeline, duration } = previewTimeline(element, animation);
    let frame = 0;
    let origin = performance.now();

    function tick(now: number) {
      let time = now - origin;
      if (time >= duration && loop) {
        origin = now;
        time = 0;
      }

      const finished = time >= duration;
      if (box.current) { box.current.innerHTML = timeline.frame(finished ? duration : time); }
      if (!finished) { frame = requestAnimationFrame(tick); }
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [element, animation, loop, run]);

  return <div className="previewBox">
    <div ref={box} className="previewStage" aria-label="Animation preview" />
    <div className="previewBar">
      <button type="button" className="roundBtn" title="Replay" onClick={() => setRun(run + 1)}>↻</button>
      <button type="button" className={`loopToggle ${loop ? 'on' : ''}`} aria-pressed={loop} title="Loop preview"
        onClick={() => setLoop(!loop)}>∞ Loop</button>
    </div>
  </div>;
}

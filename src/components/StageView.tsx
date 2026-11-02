import { useEffect, useRef, type PointerEvent } from "react";
import { Stage } from "../engine/stage";
import { bounds, moveElement } from '../engine/geometry';
import type { Point, SceneElement } from '../engine/types';
import { COMPONENT_DRAG } from '../engine/components';

interface Props {
  ratio: string;
  onReady: (stage: Stage) => void;
  size: [number, number];
  sceneKey: string;
  elements: SceneElement[];
  selected: number | null;
  editing: boolean;
  onSelect: (index: number | null) => void;
  onMove: (index: number, element: SceneElement) => void;
  onDropComponent?: (id: string, point: Point) => void;
}

export function StageView({ ratio, onReady, size, sceneKey, elements, selected, editing, onSelect, onMove, onDropComponent }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ sceneKey: string; index: number; start: Point; element: SceneElement } | null>(null);

  useEffect(() => {
    if (svgRef.current) {
      onReady(new Stage(svgRef.current));
    }
  }, [onReady]);

  function point(e: PointerEvent<SVGSVGElement>): Point {
    const svg = e.currentTarget;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    return [p.x, p.y];
  }

  function start(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) { return; }
    const target = (e.target as SVGElement).closest('[data-index]');
    if (!target) { onSelect(null); return; }
    const index = Number(target.getAttribute('data-index'));
    drag.current = { sceneKey, index, start: point(e), element: structuredClone(elements[index]) };
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelect(index);
  }

  return (
    <div className="canvas" style={{ aspectRatio: ratio }}>
      <svg ref={svgRef} className="stage" aria-label="Scene preview" />
      {editing && (
        <svg className="canvasOverlay" viewBox={`0 0 ${size[0]} ${size[1]}`}
          onDragOver={(e) => {
            if (!onDropComponent || !e.dataTransfer.types.includes(COMPONENT_DRAG)) { return; }
            e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
          }}
          onDrop={(e) => {
            const id = e.dataTransfer.getData(COMPONENT_DRAG);
            if (!id || !onDropComponent) { return; }
            e.preventDefault();
            const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
            onDropComponent(id, [p.x, p.y]);
          }}
          aria-label="Visual canvas editor" onPointerDown={start}
          onPointerMove={(e) => {
            if (!drag.current || drag.current.sceneKey !== sceneKey) { drag.current = null; return; }
            const [x, y] = point(e);
            const { index, start: [sx, sy], element } = drag.current;
            onMove(index, moveElement(element, x - sx, y - sy));
          }}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
          onLostPointerCapture={() => { drag.current = null; }}>
          {elements.map((el, i) => {
            const b = bounds(el);
            const padding = 6;
            return <rect key={i} data-index={i} x={b.x - padding} y={b.y - padding}
              width={b.w + padding * 2} height={b.h + padding * 2}
              className={selected === i ? 'shapeHit selected' : 'shapeHit'}
              role="button" tabIndex={0} aria-label={`Select ${el.type} ${i + 1}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault(); e.stopPropagation(); onSelect(i);
                }
              }} />;
          })}
        </svg>
      )}
    </div>
  );
}

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { Stage } from "../engine/stage";
import { bounds, type Bounds, boxBetween, elementsInBox, Corner, dragBox, hasCorners, locksAspect, resizeElement, resizeMany, unionBounds, moveElement, movePoint, insertPoint, removePoint, nearestSegment, shapePoints } from '../engine/geometry';
import type { CameraKey, Point, SceneElement } from '../engine/types';
import { cameraTransform, type CameraView } from '../engine/camera';
import type { OrderMark } from '../engine/timeline';
import { BadgeMode } from './badgeMode';
import type { PenStyle } from '../engine/stroke';
import { resolveColor } from '../engine/palette';
import { COMPONENT_DRAG } from '../engine/components';

const HANDLE_RADIUS_PX = 6;
const CORNER_PX = 10;
// Smaller drags count as a click on empty space.
const MIN_AREA_DRAG_PX = 4;
const CORNER_CURSOR: Record<Corner, string> = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' };
const INSERT_DISTANCE_PX = 10;
const BADGE_HEIGHT = 22;
const BADGE_CHAR_WIDTH = 8;
const BADGE_PADDING = 12;
const BADGE_FONT_PX = 12;
const BADGE_TEXT_DROP = 4;
const MS_PER_SECOND = 1000;

// Same shape with its Move destination dragged by dx, dy.
function moveDestination(element: SceneElement, dx: number, dy: number): SceneElement {
  const a = element.animation;
  if (!a?.move) { return element; }
  const [bx, by] = a.move.by;
  return { ...element, animation: { ...a, move: { ...a.move, by: [Math.round(bx + dx), Math.round(by + dy)] } } } as SceneElement;
}

function badgeLabel(mark: OrderMark, mode: BadgeMode): string {
  if (mode === BadgeMode.OrderTime) {
    return `${mark.order} · ${(mark.startMs / MS_PER_SECOND).toFixed(1)}s`;
  }
  return String(mark.order);
}

interface Props {
  ratio: string;
  onReady: (stage: Stage) => void;
  size: [number, number];
  sceneKey: string;
  elements: SceneElement[];
  selected: number | null;
  // Extra shapes picked with Shift or Cmd, shown selected too.
  picked?: number[];
  editing: boolean;
  marks: OrderMark[];
  badgeMode: BadgeMode;
  pen: PenStyle | null;
  // Set while the Fill tool is on: a click fills the area around it.
  onFillAt?: (point: Point) => void;
  onStroke: (points: Point[]) => void;
  onSelect: (index: number | null, additive?: boolean, exact?: boolean) => void;
  // Members of an element's group (just itself when ungrouped).
  groupOf?: (index: number) => number[];
  onMove: (index: number, element: SceneElement) => void;
  // Several picked shapes moved together.
  onMoveMany?: (changes: [number, SceneElement][]) => void;
  onDropComponent?: (id: string, point: Point) => void;
  // Caption area; clicking it opens the caption style.
  captionHit?: Bounds;
  onCaption?: () => void;
  // Drag on empty space to pick everything the box touches.
  onPickArea?: (indexes: number[], additive: boolean) => void;
  // Camera view being aimed: its frame shows and drags to pan.
  camera?: CameraKey;
  onCamera?: (key: CameraKey) => void;
  // Camera of the timeline frame on the stage (after a scrub), so clicks land on what's shown.
  view?: CameraView;
}

export function StageView({ ratio, onReady, size, sceneKey, elements, selected, picked = [], editing, marks, badgeMode, pen, onFillAt, onStroke, onSelect, onMove, onDropComponent, captionHit, onCaption, onPickArea, onMoveMany, groupOf, camera, onCamera, view }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  // Canvas units per screen pixel, so handles stay the same size on any canvas.
  const [screenUnit, setUnit] = useState(1);
  // Overlay layer, zoomed like the frame on the stage; pointer maths go through it.
  const layerRef = useRef<SVGGElement>(null);
  const unit = screenUnit / (view?.zoom ?? 1);
  const stroke = useRef<Point[] | null>(null);
  const [live, setLive] = useState<Point[]>([]);
  const handleDrag = useRef<{ sceneKey: string; index: number; point: number; element: SceneElement } | null>(null);
  const drag = useRef<{ sceneKey: string; index: number; start: Point; element: SceneElement } | null>(null);
  const groupDrag = useRef<{ sceneKey: string; start: Point; items: [number, SceneElement][] } | null>(null);
  // Several picked shapes scaled together by a corner of their shared box.
  const groupResize = useRef<{ sceneKey: string; corner: Corner; from: Bounds; items: SceneElement[]; lock: boolean } | null>(null);
  const area = useRef<{ start: Point; additive: boolean } | null>(null);
  const [areaBox, setAreaBox] = useState<Bounds | null>(null);
  const resize = useRef<{ sceneKey: string; index: number; corner: Corner; from: Bounds; element: SceneElement } | null>(null);
  // Dragging where the selected shape glides to (its Move destination).
  const moveDrag = useRef<{ sceneKey: string; index: number; start: Point; element: SceneElement } | null>(null);
  const cameraDrag = useRef<{ sceneKey: string; start: Point; key: CameraKey } | null>(null);

  useEffect(() => {
    if (svgRef.current) {
      onReady(new Stage(svgRef.current));
    }
  }, [onReady]);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) { return; }

    const observer = new ResizeObserver(() => {
      if (el.clientWidth > 0) { setUnit(size[0] / el.clientWidth); }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [size]);

  // Screen point to page coordinates, through the camera when the stage is zoomed.
  function pagePoint(e: { clientX: number; clientY: number; currentTarget: SVGSVGElement }): Point {
    const ctm = (layerRef.current ?? e.currentTarget).getScreenCTM()!;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [p.x, p.y];
  }

  function point(e: PointerEvent<SVGSVGElement>): Point {
    return pagePoint(e);
  }

  function start(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) { return; }
    if (onFillAt) { onFillAt(point(e)); return; }
    if (pen) {
      stroke.current = [point(e)];
      setLive(stroke.current);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if ((e.target as SVGElement).closest('[data-camera]') && camera) {
      cameraDrag.current = { sceneKey, start: point(e), key: camera };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if ((e.target as SVGElement).closest('[data-move]') && selected !== null) {
      moveDrag.current = { sceneKey, index: selected, start: point(e), element: structuredClone(elements[selected]) };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const handle = (e.target as SVGElement).closest('[data-handle]');
    if (handle && selected !== null) {
      handleDrag.current = { sceneKey, index: selected, point: Number(handle.getAttribute('data-handle')), element: structuredClone(elements[selected]) };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const cornerEl = (e.target as SVGElement).closest('[data-corner]');
    if (cornerEl && picked.length > 1 && onMoveMany) {
      groupResize.current = { sceneKey, corner: cornerEl.getAttribute('data-corner') as Corner, from: unionBounds(elements, picked),
        items: structuredClone(elements), lock: picked.some((i) => locksAspect(elements[i])) };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (cornerEl && selected !== null) {
      const element = structuredClone(elements[selected]);
      resize.current = { sceneKey, index: selected, corner: cornerEl.getAttribute('data-corner') as Corner, from: bounds(element), element };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const target = (e.target as SVGElement).closest('[data-index]');
    if (!target && (e.target as SVGElement).closest('[data-caption]')) { onCaption?.(); return; }
    if (!target) {
      if (!onPickArea) { onSelect(null); return; }
      area.current = { start: point(e), additive: e.shiftKey || e.metaKey };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const index = Number(target.getAttribute('data-index'));
    if (e.shiftKey || e.metaKey) { onSelect(index, true); return; }
    // Pressing a grouped part (without Alt) selects and drags its whole group.
    const members = e.altKey ? [index] : groupOf?.(index) ?? [index];
    if (onMoveMany && members.length > 1 && !picked.includes(index)) {
      onSelect(index);
      groupDrag.current = { sceneKey, start: point(e), items: members.map((i) => [i, structuredClone(elements[i])]) };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    // Pressing a picked shape drags the whole pick and keeps it picked.
    if (!e.altKey && onMoveMany && picked.length > 1 && picked.includes(index)) {
      groupDrag.current = { sceneKey, start: point(e), items: picked.map((i) => [i, structuredClone(elements[i])]) };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    drag.current = { sceneKey, index, start: point(e), element: structuredClone(elements[index]) };
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelect(index, false, e.altKey);
  }

  // Double-click a handle to remove its point, or a line to add a point there.
  function editPoints(e: MouseEvent<SVGSVGElement>) {
    if (pen || selected === null) { return; }

    const handle = (e.target as SVGElement).closest('[data-handle]');
    if (handle) {
      onMove(selected, removePoint(elements[selected], Number(handle.getAttribute('data-handle'))));
      return;
    }

    const p = pagePoint(e);
    const near = nearestSegment(elements[selected], p);
    if (near && near.distance <= INSERT_DISTANCE_PX * unit) {
      onMove(selected, insertPoint(elements[selected], near.index, p));
    }
  }

  // End a drag-select: a tiny drag is a click on empty space.
  function finishArea(end: Point) {
    const started = area.current;
    area.current = null;
    setAreaBox(null);
    if (!started || !onPickArea) { return; }
    const box = boxBetween(started.start, end);
    if (Math.max(box.w, box.h) < MIN_AREA_DRAG_PX * unit) {
      if (!started.additive) { onSelect(null); }
      return;
    }
    onPickArea(elementsInBox(elements, box), started.additive);
  }

  function finishStroke() {
    const points = stroke.current;
    stroke.current = null;
    setLive([]);
    if (points) { onStroke(points); }
  }

  return (
    <div className="canvas" style={{ aspectRatio: ratio }}>
      <svg ref={svgRef} className="stage" aria-label="Scene preview" />
      {editing && (
        <svg className={pen || onFillAt ? "canvasOverlay penActive" : "canvasOverlay"} viewBox={`0 0 ${size[0]} ${size[1]}`}
          onDragOver={(e) => {
            if (!onDropComponent || !e.dataTransfer.types.includes(COMPONENT_DRAG)) { return; }
            e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
          }}
          onDrop={(e) => {
            const id = e.dataTransfer.getData(COMPONENT_DRAG);
            if (!id || !onDropComponent) { return; }
            e.preventDefault();
            onDropComponent(id, pagePoint(e));
          }}
          aria-label="Visual canvas editor" onPointerDown={start}
          onPointerMove={(e) => {
            if (stroke.current) {
              stroke.current = [...stroke.current, point(e)];
              setLive(stroke.current);
              return;
            }
            if (area.current) {
              setAreaBox(boxBetween(area.current.start, point(e)));
              return;
            }
            if (groupResize.current && onMoveMany) {
              if (groupResize.current.sceneKey !== sceneKey) { groupResize.current = null; return; }
              const { corner, from, items, lock } = groupResize.current;
              const scaled = resizeMany(items, picked, from, dragBox(from, corner, point(e), lock || e.shiftKey));
              onMoveMany(picked.map((i) => [i, scaled[i]]));
              return;
            }
            if (resize.current) {
              if (resize.current.sceneKey !== sceneKey) { resize.current = null; return; }
              const { index, corner, from, element } = resize.current;
              const to = dragBox(from, corner, point(e), locksAspect(element) || e.shiftKey);
              onMove(index, resizeElement(element, from, to));
              return;
            }
            if (cameraDrag.current && onCamera) {
              if (cameraDrag.current.sceneKey !== sceneKey) { cameraDrag.current = null; return; }
              const { start: [sx, sy], key } = cameraDrag.current;
              const [x, y] = point(e);
              onCamera({ ...key, x: key.x + x - sx, y: key.y + y - sy });
              return;
            }
            if (moveDrag.current) {
              if (moveDrag.current.sceneKey !== sceneKey) { moveDrag.current = null; return; }
              const { index, start: [sx, sy], element } = moveDrag.current;
              const [x, y] = point(e);
              onMove(index, moveDestination(element, x - sx, y - sy));
              return;
            }
            if (handleDrag.current) {
              if (handleDrag.current.sceneKey !== sceneKey) { handleDrag.current = null; return; }
              const { index, point: pointIndex, element } = handleDrag.current;
              onMove(index, movePoint(element, pointIndex, point(e)));
              return;
            }
            if (groupDrag.current && onMoveMany) {
              if (groupDrag.current.sceneKey !== sceneKey) { groupDrag.current = null; return; }
              const [x, y] = point(e);
              const { start: [sx, sy], items } = groupDrag.current;
              onMoveMany(items.map(([i, el]) => [i, moveElement(el, x - sx, y - sy)]));
              return;
            }
            if (!drag.current || drag.current.sceneKey !== sceneKey) { drag.current = null; return; }
            const [x, y] = point(e);
            const { index, start: [sx, sy], element } = drag.current;
            onMove(index, moveElement(element, x - sx, y - sy));
          }}
          onPointerUp={(e) => { finishArea(point(e)); groupResize.current = null; groupDrag.current = null; drag.current = null; handleDrag.current = null; resize.current = null; moveDrag.current = null; cameraDrag.current = null; finishStroke(); }}
          onPointerCancel={() => { area.current = null; setAreaBox(null); groupResize.current = null; groupDrag.current = null; drag.current = null; handleDrag.current = null; resize.current = null; moveDrag.current = null; cameraDrag.current = null; stroke.current = null; setLive([]); }}
          onLostPointerCapture={() => { groupResize.current = null; groupDrag.current = null; drag.current = null; handleDrag.current = null; resize.current = null; moveDrag.current = null; cameraDrag.current = null; }}
          onDoubleClick={editPoints}>
          {captionHit && onCaption && <rect data-caption x={captionHit.x} y={captionHit.y} width={captionHit.w} height={captionHit.h}
            className="captionHit" role="button" aria-label="Caption style" />}
          <g ref={layerRef} transform={view ? cameraTransform(view, size) : undefined}>
          {elements.map((el, i) => {
            // Hidden shapes can't be clicked on the stage; pick them in the list.
            if (el.hidden) { return null; }
            const b = bounds(el);
            const padding = 6;
            return <rect key={i} data-index={i} x={b.x - padding} y={b.y - padding}
              width={b.w + padding * 2} height={b.h + padding * 2}
              className={selected === i || picked.includes(i) ? 'shapeHit selected' : 'shapeHit'}
              role="button" tabIndex={0} aria-label={`Select ${el.type} ${marks[i]?.order ?? i + 1}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault(); e.stopPropagation(); onSelect(i, e.shiftKey || e.metaKey);
                }
              }} />;
          })}
          {camera && <g className="cameraFrame">
            {/* Only the edge and the centre handle grab, so shapes inside stay clickable. */}
            <rect data-camera x={camera.x - size[0] / camera.zoom / 2} y={camera.y - size[1] / camera.zoom / 2}
              width={size[0] / camera.zoom} height={size[1] / camera.zoom} />
            <circle data-camera cx={camera.x} cy={camera.y} r={HANDLE_RADIUS_PX * 1.5 * unit} aria-label="Drag to aim the camera" />
          </g>}
          {areaBox && <rect className="areaBox" x={areaBox.x} y={areaBox.y} width={areaBox.w} height={areaBox.h} pointerEvents="none" />}
          {pen && live.length > 1 && <polyline points={live.map((p) => p.join(',')).join(' ')} fill="none"
            stroke={resolveColor(pen.color)} strokeWidth={pen.width} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />}
          {!pen && selected !== null && elements[selected] && (picked.length <= 1 || onMoveMany) && (() => {
            // Corner handles to resize the selected shape, or the box around all picked shapes.
            const multi = picked.length > 1;
            if (!multi && !hasCorners(elements[selected])) { return null; }
            const b = multi ? unionBounds(elements, picked.filter((i) => i < elements.length)) : bounds(elements[selected]);
            const side = CORNER_PX * unit;
            const corners: [Corner, number, number][] = [[Corner.NW, b.x, b.y], [Corner.NE, b.x + b.w, b.y], [Corner.SW, b.x, b.y + b.h], [Corner.SE, b.x + b.w, b.y + b.h]];
            return <>
              {multi && <rect className="pickBox" x={b.x} y={b.y} width={b.w} height={b.h} pointerEvents="none" />}
              {corners.map(([corner, x, y]) => <rect key={corner} data-corner={corner} x={x - side / 2} y={y - side / 2}
                width={side} height={side} className="resizeHandle" style={{ cursor: CORNER_CURSOR[corner] }} />)}
            </>;
          })()}
          {!pen && selected !== null && picked.length <= 1 && elements[selected]?.animation?.move && (() => {
            // Where the shape glides to: dashed ghost box, path and a handle to drag.
            const b = bounds(elements[selected]);
            const [dx, dy] = elements[selected].animation!.move!.by;
            const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
            return <g className="moveGuide">
              <rect x={b.x + dx} y={b.y + dy} width={b.w} height={b.h} pointerEvents="none" />
              <line x1={cx} y1={cy} x2={cx + dx} y2={cy + dy} pointerEvents="none" />
              <circle data-move cx={cx + dx} cy={cy + dy} r={HANDLE_RADIUS_PX * 1.5 * unit} aria-label="Drag to set where it moves to" />
            </g>;
          })()}
          {/* Point handles last, so they win over resize corners where they overlap. */}
          {!pen && selected !== null && picked.length <= 1 && shapePoints(elements[selected])?.map(([x, y], i) =>
            <circle key={`handle-${i}`} data-handle={i} cx={x} cy={y} r={HANDLE_RADIUS_PX * unit} className="pointHandle" />)}
          {badgeMode !== BadgeMode.Off && elements.map((el, i) => {
            const mark = marks[i];
            if (!mark || el.hidden) { return null; }

            // Pill at the element's top-left corner, drawn above hit areas.
            const b = bounds(el);
            const label = badgeLabel(mark, badgeMode);
            // Sized in screen pixels, so badges look the same on any canvas.
            const height = BADGE_HEIGHT * unit;
            const width = Math.max(BADGE_HEIGHT, label.length * BADGE_CHAR_WIDTH + BADGE_PADDING) * unit;
            return <g key={`badge-${i}`} className={selected === i ? 'orderBadge on' : 'orderBadge'} aria-hidden="true">
              <rect x={b.x} y={b.y - height / 2} width={width} height={height} rx={height / 2} />
              <text x={b.x + width / 2} y={b.y + BADGE_TEXT_DROP * unit} textAnchor="middle" fontSize={BADGE_FONT_PX * unit}>{label}</text>
            </g>;
          })}
          </g>
        </svg>
      )}
    </div>
  );
}

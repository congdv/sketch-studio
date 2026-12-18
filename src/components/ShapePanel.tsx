import { bounds, moveElement } from '../engine/geometry';
import type { Ref } from 'react';
import { NO_COLOR } from '../engine/palette';
import type { Cue, ElementAnimation, SceneElement } from '../engine/types';
import type { OrderMark } from '../engine/timeline';
import { HighlightKind } from '../engine/highlight';
import { MotionCard } from './MotionCard';
import { Pen, PENS } from '../engine/ink';
import { FillPattern } from './FillPattern';
import { FigureCard } from './FigureCard';
import { DEFAULT_WEIGHT, TEXT_WEIGHTS, shapeGlyph, shapeKind, shapeName } from './shapeLabel';
import { Card, Segmented, Swatches } from './ui';

const MS_PER_SECOND = 1000;
const POINT_TYPES = new Set(['line', 'arrow', 'path', 'polygon']);
const FILL_TYPES = new Set(['rect', 'ellipse', 'polygon']);

interface Props {
  element: SceneElement;
  mark: OrderMark;
  animation: ElementAnimation;
  onChange: (element: SceneElement) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  // Copy to paste into another scene or project (Cmd/Ctrl+C).
  onCopy: () => void;
  onDeselect: () => void;
  onEditComponent?: (id: string) => void;
  // Plain shapes: turn into a component (with shapes inside it) and open the editor.
  onMakeComponent?: () => void;
  insideCount?: number;
  sceneMs?: number;
  cues?: Cue[];
  onPlay?: () => void;
  soundInput?: Ref<HTMLSelectElement>;
  // Add a hand-drawn circle or underline that draws in right after this shape.
  onHighlight?: (kind: HighlightKind) => void;
  // Morphing shape: put the shape it turns into back as its own shape.
  onSplitMorph?: () => void;
}

// Number field in the "Place" grid: small label on the left.
function num(label: string, value: number, update: (value: number) => void, min?: number) {
  return <label className="inline" key={label}><span>{label}</span>
    <input type="number" aria-label={label} value={Math.round(value * 100) / 100} min={min} onChange={(e) => {
      const n = e.target.valueAsNumber;
      if (Number.isFinite(n) && (min === undefined || n >= min)) { update(n); }
    }} /></label>;
}

// Selected shape: name, place, colour, motion, duplicate and delete.
export function ShapePanel({ element, mark, animation, onChange, onDelete, onDuplicate, onCopy, onDeselect, onEditComponent, onMakeComponent, insideCount = 0, onPlay, sceneMs, cues, onHighlight, onSplitMorph, soundInput }: Props) {
  const box = bounds(element);
  const move = (dx: number, dy: number) => onChange(moveElement(element, dx, dy));

  return <>
    <div className="panelHead">
      <div className="glyphTile">{shapeGlyph(element.type)}</div>
      <div>
        <h2 className="panelTitle">{shapeName(element)}</h2>
        <div className="panelSub">{shapeKind(element.type)} · appears #{mark.order} at {(mark.startMs / MS_PER_SECOND).toFixed(1)}s</div>
      </div>
      <button type="button" className="closeBtn" title="Back to scene" onClick={onDeselect}>✕</button>
    </div>

    {element.type === 'group' && onEditComponent && <button type="button" className="linkCard" onClick={() => onEditComponent(element.componentId)}>
      <span><span className="accent">❖</span> Edit component<br />
        <span className="hint">Changes only this copy · the library stays as it is</span></span>
      <span className="arrow">→</span>
    </button>}

    {element.type !== 'group' && onMakeComponent && <button type="button" className="linkCard" onClick={onMakeComponent}>
      <span><span className="accent">❖</span> Make component &amp; edit<br />
        <span className="hint">{insideCount ? `Includes ${insideCount} shape${insideCount > 1 ? 's' : ''} inside it. ` : ''}Redraw it with AI or paste an SVG.</span></span>
      <span className="arrow">→</span>
    </button>}

    <Card title="Place">
      <div className="grid2">
        {num('X', box.x, (x) => move(x - box.x, 0))}
        {num('Y', box.y, (y) => move(0, y - box.y))}
        {(element.type === 'rect' || element.type === 'ellipse') && <>
          {num('W', element.w, (w) => onChange({ ...element, w }), 1)}
          {num('H', element.h, (h) => onChange({ ...element, h }), 1)}
        </>}
        {element.type === 'figure' && num('Height', element.height, (height) => onChange({ ...element, height }), 20)}
        {element.type === 'group' && <>
          {num('Scale', element.scale, (scale) => onChange({ ...element, scale }), 0.05)}
          {num('Turn °', element.rotation, (rotation) => onChange({ ...element, rotation }))}
        </>}
        {element.type === 'text' && <>
          <label className="inline full"><span>Text</span>
            <input aria-label="Text" value={element.text} onChange={(e) => onChange({ ...element, text: e.target.value })} /></label>
          {num('Size', element.size ?? 32, (size) => onChange({ ...element, size }), 1)}
        </>}
        {element.type !== 'text' && element.type !== 'group' && num('Line', element.width ?? 3, (width) => onChange({ ...element, width }), 0)}
      </div>

      {element.type === 'text' && <>
        <Segmented label="Text weight" options={TEXT_WEIGHTS} value={element.weight ?? DEFAULT_WEIGHT}
          onChange={(weight) => onChange({ ...element, weight })} />
        <span className="hint">Colour · {element.color ?? 'ink'}</span>
        <Swatches label="Text colour" value={element.color ?? 'ink'} onChange={(color) => onChange({ ...element, color })} />
      </>}
      {element.type !== 'text' && element.type !== 'group' && <>
        {element.type !== 'figure' && <Segmented label="Pen" options={PENS} value={element.pen ?? Pen.Sketch}
          onChange={(pen) => onChange({ ...element, pen })} />}
        <span className="hint">Line colour · {element.stroke ?? 'ink'}</span>
        <Swatches label="Line colour" allowNone={FILL_TYPES.has(element.type)} value={element.stroke ?? 'ink'}
          onChange={(stroke) => onChange({ ...element, stroke })} />
        {element.type !== 'figure' && FILL_TYPES.has(element.type) && <>
          <span className="hint">Fill · {element.fill ?? NO_COLOR}</span>
          <Swatches label="Fill colour" allowNone value={element.fill ?? NO_COLOR} onChange={(fill) => onChange({ ...element, fill })} />
          {(element.fill ?? NO_COLOR) !== NO_COLOR && <FillPattern value={element} onChange={(patch) => onChange({ ...element, ...patch })} />}
        </>}
      </>}
      {POINT_TYPES.has(element.type) && <span className="hint">Drag a point to reshape. Double-click the line to add a point, a point to remove it.</span>}
    </Card>

    {element.type === 'figure' && <FigureCard figure={element} shownAt={animation.start + animation.duration} sceneMs={sceneMs} onChange={onChange} />}

    <MotionCard animation={animation} custom={!!element.animation} element={element} onPlay={onPlay} sceneMs={sceneMs} cues={cues}
      soundInput={soundInput} sound={element.sound} onSound={sound => onChange({ ...element, sound })}
      onChange={(next) => onChange({ ...element, animation: next })} />

    {onSplitMorph && <button type="button" className="btn btn-text" onClick={onSplitMorph}>⤳ Stop morphing · keep both shapes</button>}

    {onHighlight && <Card title="Point at it">
      <div className="btnRow">
        <button type="button" className="btn btn-ghost" onClick={() => onHighlight(HighlightKind.Circle)}>◯ Circle it</button>
        <button type="button" className="btn btn-ghost" onClick={() => onHighlight(HighlightKind.Underline)}>⎁ Underline</button>
      </div>
      <span className="hint">Adds a red mark that draws in right after this shape. Shake or jump it under Motion.</span>
    </Card>}

    <div className="btnRow">
      <button type="button" className="btn btn-ghost" onClick={onDuplicate}>⧉ Duplicate</button>
      <button type="button" className="btn btn-ghost" title="Copy (⌘C), then paste in any scene or project (⌘V)" onClick={onCopy}>Copy</button>
      <button type="button" className="btn btn-ghost btn-danger" onClick={onDelete}>Delete</button>
    </div>
  </>;
}

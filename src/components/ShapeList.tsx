import { useEffect, useRef, useState } from 'react';
import type { Scene } from '../engine/types';
import { elementOrder, moveInOrder } from '../engine/timeline';
import { shapeGlyph, shapeName } from './shapeLabel';

const MS_PER_SECOND = 1000;

interface Props {
  scene: Scene;
  selected: number | null;
  onSelect: (index: number, additive?: boolean) => void;
  onScene: (scene: Scene) => void;
}

// Shapes in appearance order. Drag a row to change when it appears.
export function ShapeList({ scene, selected, onSelect, onScene }: Props) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  // Keep the selected row visible, scrolling only the list itself.
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector('[aria-pressed="true"]');
    if (!list || !row) { return; }

    const listBox = list.getBoundingClientRect();
    const rowBox = row.getBoundingClientRect();
    if (rowBox.top < listBox.top) {
      list.scrollTop -= listBox.top - rowBox.top;
      return;
    }
    if (rowBox.bottom > listBox.bottom) { list.scrollTop += rowBox.bottom - listBox.bottom; }
  }, [selected]);

  function drop(to: number) {
    if (dragFrom !== null) { onScene({ ...scene, elements: moveInOrder(scene, dragFrom, to) }); }
    setDragFrom(null);
    setDragOver(null);
  }

  // Same numbers as the stage badges, listed in the order shapes appear.
  const marks = elementOrder(scene);
  const rows = scene.elements
    .map((el, i) => ({ el, i, mark: marks[i] }))
    .sort((a, b) => a.mark.order - b.mark.order || a.i - b.i);

  if (!rows.length) { return <p className="hint">Nothing here yet. Add a shape from the left rail.</p>; }

  return <div className="shapeList" aria-label="Scene shapes" ref={listRef}>
    {rows.map(({ el, i, mark }, position) => <button key={i} type="button" draggable
      className={`shapeRow ${selected === i ? 'on' : ''} ${dragOver === position && dragFrom !== position ? 'dropTarget' : ''}`}
      aria-pressed={selected === i} onClick={(e) => onSelect(i, e.shiftKey || e.metaKey)}
      onDragStart={() => setDragFrom(position)}
      onDragOver={(e) => { e.preventDefault(); setDragOver(position); }}
      onDrop={(e) => { e.preventDefault(); drop(position); }}
      onDragEnd={() => { setDragFrom(null); setDragOver(null); }}>
      <span className="num">{mark.order}</span>
      <span className="glyph">{shapeGlyph(el.type)}</span>
      <span className="name">{shapeName(el)}</span>
      <span className="at">{(mark.startMs / MS_PER_SECOND).toFixed(1)}s</span>
    </button>)}
  </div>;
}

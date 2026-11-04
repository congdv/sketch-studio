import { useEffect, useRef, useState } from 'react';
import type { Scene } from '../engine/types';
import { elementOrder, moveInOrder } from '../engine/timeline';
import { shapeGlyph, shapeName } from './shapeLabel';
import { groupName } from '../engine/groups';

const MS_PER_SECOND = 1000;

interface Props {
  scene: Scene;
  selected: number | null;
  // Other picked rows, shown highlighted too.
  picked?: number[];
  onSelect: (index: number, additive?: boolean, exact?: boolean) => void;
  // Shift-click: pick every row between the last clicked one and this one.
  onPickRange?: (indexes: number[]) => void;
  onScene: (scene: Scene) => void;
}

// Shapes in appearance order. Drag a row to change when it appears.
export function ShapeList({ scene, selected, picked = [], onSelect, onPickRange, onScene }: Props) {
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

  // Shift: range from the selected row. Cmd/Ctrl: toggle one row. Else: select one.
  function click(index: number, position: number, shift: boolean, toggle: boolean, exact: boolean) {
    const anchor = rows.findIndex((r) => r.i === selected);
    if (shift && onPickRange && anchor >= 0) {
      const [from, to] = anchor < position ? [anchor, position] : [position, anchor];
      onPickRange(rows.slice(from, to + 1).map((r) => r.i));
      return;
    }
    onSelect(index, toggle || shift, exact);
  }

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
      className={`shapeRow ${selected === i || picked.includes(i) ? 'on' : ''} ${dragOver === position && dragFrom !== position ? 'dropTarget' : ''}`}
      aria-pressed={selected === i} onClick={(e) => click(i, position, e.shiftKey, e.metaKey || e.ctrlKey, e.altKey)}
      onDragStart={() => setDragFrom(position)}
      onDragOver={(e) => { e.preventDefault(); setDragOver(position); }}
      onDrop={(e) => { e.preventDefault(); drop(position); }}
      onDragEnd={() => { setDragFrom(null); setDragOver(null); }}>
      <span className="num">{mark.order}</span>
      <span className="glyph">{shapeGlyph(el.type)}</span>
      <span className="name">{shapeName(el)}</span>
      {groupName(el) && <span className="groupTag" title="Click picks the whole group, Alt-click just this part">▣ {groupName(el)}</span>}
      <span className="at">{(mark.startMs / MS_PER_SECOND).toFixed(1)}s</span>
    </button>)}
  </div>;
}

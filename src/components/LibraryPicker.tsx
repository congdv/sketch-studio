import type { DrawingComponent } from '../engine/types';
import { COMPONENT_DRAG } from '../engine/components';
import { Card } from './ui';

interface Props {
  components: DrawingComponent[];
  onAdd: (component: DrawingComponent) => void;
}

// Component editor: insert a copy of another library component's parts.
export function LibraryPicker({ components, onAdd }: Props) {
  return <>
    <h2 className="panelTitle">Library</h2>
    <span className="hint">Adds a copy of a component's parts here, as one group. Drag a card onto the canvas to place it.</span>
    {components.length ? <div className="libCards">
      {components.map((c) => <article key={c.id} className="libCard" draggable onDragStart={(e) => {
        e.dataTransfer.setData(COMPONENT_DRAG, c.id); e.dataTransfer.effectAllowed = 'copy';
      }}>
        <div className="libThumb">{c.name.charAt(0).toUpperCase()}</div>
        <div className="libName"><strong>{c.name}</strong><span>{c.elements.length} parts</span></div>
        <div className="btnRow"><button type="button" className="addBtn" onClick={() => onAdd(c)}>＋ Add</button></div>
      </article>)}
    </div> : <Card><span className="hint">No other components in your library yet.</span></Card>}
  </>;
}

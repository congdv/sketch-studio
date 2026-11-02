import { PALETTE, NO_COLOR, resolveColor } from '../engine/palette';

const MIN_WIDTH = 1;
const MAX_WIDTH = 20;
const COLORS = Object.keys(PALETTE).filter((name) => name !== NO_COLOR);

interface Props {
  on: boolean;
  color: string;
  width: number;
  canUndo: boolean;
  onToggle: () => void;
  onColor: (color: string) => void;
  onWidth: (width: number) => void;
  onUndo: () => void;
}

export function PenPanel({ on, color, width, canUndo, onToggle, onColor, onWidth, onUndo }: Props) {
  return <div className="penPanel">
    <div className="row">
      <button className={on ? 'primary' : ''} aria-pressed={on} onClick={onToggle}>✎ Pen</button>
      <button disabled={!canUndo} onClick={onUndo}>Undo stroke</button>
    </div>
    <div className="fields">
      <label>Pen colour
        <span className="penColor">
          <i style={{ background: resolveColor(color) }} />
          <select value={color} onChange={(e) => onColor(e.target.value)}>
            {COLORS.map((name) => <option key={name}>{name}</option>)}
          </select>
        </span>
      </label>
      <label>Pen width<input type="number" min={MIN_WIDTH} max={MAX_WIDTH} value={width} onChange={(e) => {
        const n = e.target.valueAsNumber;
        if (Number.isFinite(n) && n >= MIN_WIDTH && n <= MAX_WIDTH) { onWidth(n); }
      }} /></label>
    </div>
    {on && <p className="hint">Drag on the canvas to draw. Each stroke becomes a shape in the list.</p>}
  </div>;
}

import { Button, Card, Segmented, Swatches } from './ui';
import { Variant } from './variant';

const PEN_WIDTHS = [2, 4, 7, 12];

interface Props {
  color: string;
  width: number;
  canUndo: boolean;
  onColor: (color: string) => void;
  onWidth: (width: number) => void;
  onUndo: () => void;
  onDone: () => void;
}

// Pen tool: colour, width, undo last stroke.
export function PenPanel({ color, width, canUndo, onColor, onWidth, onUndo, onDone }: Props) {
  return <>
    <div>
      <h2 className="panelTitle">✎ Pen</h2>
      <p className="hint">Drag on the page to draw. Each stroke becomes its own shape and draws in last.</p>
    </div>
    <Card>
      <span className="hint">Colour · {color}</span>
      <Swatches label="Pen colour" value={color} onChange={onColor} />
      <span className="hint">Width</span>
      <Segmented label="Pen width" value={width} onChange={onWidth}
        options={PEN_WIDTHS.map((w) => ({ value: w, title: `${w}px`, label: <i className="penWidth" style={{ height: w }} /> }))} />
    </Card>
    <div className="btnRow">
      <button type="button" className="btn btn-ghost" disabled={!canUndo} onClick={onUndo}>↶ Undo stroke</button>
      <Button variant={Variant.Primary} onClick={onDone}>Done drawing</Button>
    </div>
  </>;
}

import { Button, Card, Swatches } from './ui';
import { Variant } from './variant';
import { FillPattern, type Pattern } from './FillPattern';

interface Props {
  color: string;
  pattern: Pattern;
  error: string;
  canUndo: boolean;
  onColor: (color: string) => void;
  onPattern: (patch: Pattern) => void;
  onUndo: () => void;
  onDone: () => void;
}

// Fill tool: settings for the next fill, like a paint bucket.
export function FillPanel({ color, pattern, error, canUndo, onColor, onPattern, onUndo, onDone }: Props) {
  return <>
    <div>
      <h2 className="panelTitle">▧ Fill</h2>
      <p className="hint">Click inside a closed area. The fill becomes its own shape and draws its strokes in last.</p>
    </div>
    <Card>
      <span className="hint">Colour · {color}</span>
      <Swatches label="Fill colour" value={color} onChange={onColor} />
      <FillPattern value={pattern} onChange={onPattern} />
    </Card>
    <div className="error" role="status">{error}</div>
    <div className="btnRow">
      <button type="button" className="btn btn-ghost" disabled={!canUndo} onClick={onUndo}>↶ Undo fill</button>
      <Button variant={Variant.Primary} onClick={onDone}>Done filling</Button>
    </div>
  </>;
}

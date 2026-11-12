import type { SoundEffects } from '../engine/types';
import { DEFAULT_EFFECT_VOLUME } from '../engine/sounds';
import { Card } from './ui';

interface Props { value?: SoundEffects; onChange: (value: SoundEffects) => void }

export function SoundEffectsPanel({ value, onChange }: Props) {
  const settings = value ?? { enabled: false, volume: DEFAULT_EFFECT_VOLUME };
  return <Card title="Motion sound effects · whole lesson">
    <label className="check"><input type="checkbox" checked={settings.enabled}
      onChange={e => onChange({ ...settings, enabled: e.target.checked })} />Add sounds to animations</label>
    <label className="range"><span>Effects volume</span><input aria-label="Effects volume" type="range" min="0" max="1" step="0.01"
      disabled={!settings.enabled} value={settings.volume} onChange={e => onChange({ ...settings, volume: Number(e.target.value) })} />
      <span>{Math.round(settings.volume * 100)}</span></label>
    <p className="hint">Pencil scratches, pops and whooshes follow your animations. Choose Auto, Off or a sound in each shape’s Motion controls. Play the scene to hear the mix.</p>
  </Card>;
}

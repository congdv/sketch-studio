import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { PALETTE, NO_COLOR } from '../engine/palette';

import { Variant } from './variant';

// Pill button from the design system.

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant };

export function Button({ variant = Variant.Ghost, className = '', ...rest }: ButtonProps) {
  return <button {...rest} className={`btn btn-${variant} ${className}`} />;
}

// White rounded card with an optional Gaegu title.
export function Card({ title, action, children }: { title?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return <section className="card">
    {(title || action) && <div className="cardHead">{title && <h3>{title}</h3>}{action}</div>}
    {children}
  </section>;
}

export interface Option<T> { value: T; label: ReactNode; disabled?: boolean; title?: string }

// Pill segmented control: one blue option, the rest flat.
export function Segmented<T extends string | number>({ options, value, onChange, label }:
  { options: Option<T>[]; value: T; onChange: (value: T) => void; label: string }) {
  return <div className="segmented" role="radiogroup" aria-label={label}>
    {options.map((o) => <button key={o.value} type="button" role="radio" aria-checked={o.value === value}
      title={o.title} disabled={o.disabled} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>)}
  </div>;
}

// − value + stepper.
export function Stepper({ label, value, onDec, onInc }: { label: string; value: string; onDec: () => void; onInc: () => void }) {
  return <div className="stepperField"><span className="fieldLabel">{label}</span>
    <div className="stepper">
      <button type="button" aria-label={`Less ${label}`} onClick={onDec}>−</button>
      <span>{value}</span>
      <button type="button" aria-label={`More ${label}`} onClick={onInc}>+</button>
    </div>
  </div>;
}

const SWATCHES = Object.keys(PALETTE).filter((name) => name !== NO_COLOR);

// Round palette swatches. Writes palette names, never raw hex.
export function Swatches({ value, onChange, allowNone = false, extra = [], label }:
  { value: string; onChange: (name: string) => void; allowNone?: boolean; extra?: string[]; label: string }) {
  // extra: raw CSS colours offered next to the palette, e.g. white for captions.
  const names = [...SWATCHES, ...extra, ...(allowNone ? [NO_COLOR] : [])];
  return <div className="swatches" role="radiogroup" aria-label={label}>
    {names.map((name) => <button key={name} type="button" role="radio" aria-checked={name === value} title={name}
      className={`${name === value ? 'on' : ''} ${name === NO_COLOR ? 'none' : ''}`}
      style={name === NO_COLOR ? undefined : { background: PALETTE[name] ?? name }} onClick={() => onChange(name)} />)}
  </div>;
}

import { useEffect, useRef, useState } from 'react';
import type { Project } from '../engine/types';
import { BadgeMode } from './badgeMode';
import { Segmented } from './ui';

interface Props {
  projects: Project[];
  currentId: string;
  badgeMode: BadgeMode;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onAiLesson: () => void;
  onBadgeMode: (mode: BadgeMode) => void;
}

const BADGE_OPTIONS = [
  { value: BadgeMode.Off, label: 'Off' },
  { value: BadgeMode.Order, label: '1, 2, 3' },
  { value: BadgeMode.OrderTime, label: 'With time' },
];

// Project pill in the header. Opens switch, rename, new, delete and badges.
export function ProjectMenu({ projects, currentId, badgeMode, onSelect, onCreate, onRename, onDelete, onAiLesson, onBadgeMode }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = projects.find((p) => p.id === currentId);

  // Close on any click outside the menu.
  useEffect(() => {
    if (!open) { return; }
    function away(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) { setOpen(false); }
    }
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open]);

  return <div className="projectMenu" ref={root}>
    <button type="button" className="projectPill" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span>{current?.name ?? 'Project'}</span><span className="hint">▾</span>
    </button>
    {open && <div className="popover">
      <label className="field"><span className="fieldLabel">Project name</span>
        <input className="input" aria-label="Project name" value={current?.name ?? ''} onChange={(e) => onRename(e.target.value)} /></label>
      <div className="menuList" aria-label="Projects">
        {projects.map((p) => <button key={p.id} type="button" className={`menuItem ${p.id === currentId ? 'on' : ''}`}
          onClick={() => { onSelect(p.id); setOpen(false); }}>{p.name}</button>)}
      </div>
      <button type="button" className="btn btn-primary wide" onClick={() => { onAiLesson(); setOpen(false); }}>✦ New lesson with AI</button>
      <div className="btnRow">
        <button type="button" className="btn btn-ghost" onClick={() => { onCreate(); setOpen(false); }}>＋ New project</button>
        <button type="button" className="btn btn-ghost btn-danger" disabled={projects.length < 2} onClick={onDelete}>Delete</button>
      </div>
      <div className="field"><span className="fieldLabel">Order badges on the page</span>
        <Segmented label="Order badges" options={BADGE_OPTIONS} value={badgeMode} onChange={onBadgeMode} /></div>
    </div>}
  </div>;
}

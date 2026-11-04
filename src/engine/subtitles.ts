import type { Cue, Project } from './types.ts';
import { sceneDuration } from './timeline.ts';

// Closed captions for the narration. Times are ms from the scene start.
// Made from the script and spread over the voice clip; the user fixes timing by hand.

const MAX_LINE_CHARS = 42;
const STEP_MS = 100;
const MAX_CUES = 500;
const MAX_TEXT = 500;
const SENTENCE_END = /[.!?…]["')\]]*$/;

const snap = (ms: number) => Math.round(ms / STEP_MS) * STEP_MS;

// Short lines (a sentence never runs into the next), timed by their length.
export function scriptCues(script: string, lengthMs: number): Cue[] {
  const words = script.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line && (line + ' ' + word).length > MAX_LINE_CHARS) { lines.push(line); line = ''; }
    line = line ? `${line} ${word}` : word;
    if (SENTENCE_END.test(word)) { lines.push(line); line = ''; }
  }
  if (line) { lines.push(line); }

  const total = lines.reduce((sum, l) => sum + l.length + 1, 0);
  let used = 0;
  return lines.map((text, i) => {
    const start = snap(used / total * lengthMs);
    used += text.length + 1;
    const end = i === lines.length - 1 ? lengthMs : snap(used / total * lengthMs);
    return { start, end, text };
  });
}

export function cueAt(cues: Cue[], timeMs: number): Cue | undefined {
  return cues.find((c) => timeMs >= c.start && timeMs < c.end);
}

// Slide one line to a new start, keeping its length and the scene bounds.
export function moveCue(cues: Cue[], index: number, startMs: number, sceneMs: number): Cue[] {
  const c = cues[index];
  const length = c.end - c.start;
  const start = Math.max(0, Math.min(sceneMs - length, snap(startMs)));
  return cues.map((cue, i) => i === index ? { ...cue, start, end: start + length } : cue);
}

// Which end of a line is dragged.
export const CueEdge = { Start: 'start', End: 'end' } as const;
export type CueEdge = typeof CueEdge[keyof typeof CueEdge];

const MIN_CUE_MS = 200;

// Move one end of a line, snapped, keeping a minimum length and the scene bounds.
export function resizeCue(cues: Cue[], index: number, edge: CueEdge, ms: number, sceneMs: number): Cue[] {
  const c = cues[index];
  const t = snap(ms);
  const next = edge === CueEdge.Start
    ? { ...c, start: Math.max(0, Math.min(c.end - MIN_CUE_MS, t)) }
    : { ...c, end: Math.min(sceneMs, Math.max(c.start + MIN_CUE_MS, t)) };
  return cues.map((cue, i) => i === index ? next : cue);
}

export function parseCues(value: unknown): Cue[] {
  if (value === undefined) { return []; }
  if (!Array.isArray(value) || value.length > MAX_CUES) { throw new Error('Captions must be a list'); }
  return value.map((raw) => {
    const c = raw as Cue;
    if (!c || !Number.isFinite(c.start) || !Number.isFinite(c.end) || c.start < 0 || c.end <= c.start
      || typeof c.text !== 'string' || c.text.length > MAX_TEXT) {
      throw new Error('Each caption needs a start before its end and some text');
    }
    return { start: c.start, end: c.end, text: c.text };
  });
}

// 00:01:02,345
function srtTime(ms: number): string {
  const pad = (n: number, w = 2) => String(Math.floor(n)).padStart(w, '0');
  return `${pad(ms / 3600000)}:${pad(ms / 60000 % 60)}:${pad(ms / 1000 % 60)},${pad(ms % 1000, 3)}`;
}

// Whole-video subtitle file for YouTube.
export function toSrt(project: Project): string {
  let offset = 0;
  const lines: string[] = [];
  for (const scene of project.scenes) {
    for (const c of scene.subtitles ?? []) {
      lines.push(`${lines.length + 1}\n${srtTime(offset + c.start)} --> ${srtTime(offset + c.end)}\n${c.text}\n`);
    }
    offset += sceneDuration(scene);
  }
  return lines.join('\n');
}

// Snap a time onto the nearest CC line start within `tolerance` ms.
export function snapToCue(ms: number, cues: Cue[], tolerance: number): number {
  const near = cues.map((c) => c.start).filter((t) => Math.abs(t - ms) <= tolerance)
    .sort((a, b) => Math.abs(a - ms) - Math.abs(b - ms))[0];
  return near ?? ms;
}

// CC lines as times counted from `offset` (e.g. when a component copy appears).
export function shiftCues(cues: Cue[], offset: number): Cue[] {
  return cues.filter((c) => c.end > offset).map((c) => ({ start: Math.max(0, c.start - offset), end: c.end - offset, text: c.text }));
}

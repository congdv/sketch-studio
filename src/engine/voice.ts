import type { Cue, Scene, SceneAudio, Rhythm as RhythmName, RhythmVoice, VoiceLibrary, VoiceLine, VoiceProfile, VoiceSetup } from './types.ts';
import { fitScene, sceneDuration } from './timeline.ts';
import { scriptCues } from './subtitles.ts';

// Cloned voice: the narration is split into sentences, each spoken in a rhythm.
// A rhythm is a reference recording of the user speaking in that style.

export const Rhythm = {
  Conversational: 'conversational', Curious: 'curious', Storytelling: 'storytelling', Excited: 'excited', Calm: 'calm',
} as const satisfies Record<string, RhythmName>;

export const RHYTHMS: { id: RhythmName; label: string; purpose: string; example: string; speed: number }[] = [
  { id: Rhythm.Conversational, label: 'Conversational', purpose: 'Natural explanations', example: 'So, how does this actually work?', speed: 1 },
  { id: Rhythm.Curious, label: 'Curious', purpose: 'Interesting questions', example: 'But why does Canada have ten provinces?', speed: 1 },
  { id: Rhythm.Storytelling, label: 'Storytelling', purpose: 'History', example: 'It all started back in 1867.', speed: 0.92 },
  { id: Rhythm.Excited, label: 'Excited', purpose: 'Surprising facts', example: "And here's the interesting part!", speed: 1.08 },
  { id: Rhythm.Calm, label: 'Calm', purpose: 'Complicated ideas', example: 'To understand this, we need to look at the map.', speed: 0.88 },
];

// Sentences to read aloud as a rhythm's reference clip: about 6-10s each, in that rhythm's mood.
const READING_SCRIPTS: Record<RhythmName, string[]> = {
  conversational: [
    "So here's the thing. Most maps look simple, but every line on them tells a little story about who lives where.",
    "Okay, let's keep this easy. You've probably seen this a hundred times, but have you ever stopped to think about it?",
    "Think of it like sharing a pizza with friends. Everyone gets a slice, but some slices are a lot bigger than others.",
  ],
  curious: [
    "But wait, why would anyone draw the border right there? And what happens to the people living on the other side?",
    "Have you ever wondered why some countries are huge and others are tiny? What decided that, and who got to choose?",
    "So what's really going on here? Why does this one small detail change everything we thought we knew?",
  ],
  storytelling: [
    "Long ago, before any of these lines existed, small groups of people crossed the land with nothing but the stars to guide them.",
    "It all began on a cold winter morning, when a handful of leaders sat down together and signed a promise that would last for centuries.",
    "Years passed, the towns grew into cities, and slowly the old stories were forgotten by almost everyone.",
  ],
  excited: [
    "And here's the amazing part! This tiny island is bigger than you'd ever guess, and almost nobody knows about it!",
    "Wow, look at that! In just ten years, the whole city doubled in size, and it's still growing fast!",
    "Get ready, because this next fact is wild! Some of these borders move every single year, all by themselves!",
  ],
  calm: [
    "Let's slow down and take this one step at a time. First, look at the shape of the land. Then, follow the river.",
    "This part can feel tricky, so there's no rush. We'll look at each piece on its own, and then put them together.",
    "Take a breath and look at the map again. Notice how each region connects to the next, like pieces of a puzzle.",
  ],
};

// The n-th reading script for a rhythm, wrapping around so "another sentence" never runs out.
export function readingScript(rhythm: RhythmName, n: number): string {
  const list = READING_SCRIPTS[rhythm];
  return list[n % list.length];
}

// How the example voice reads each rhythm (speech rate and pitch, 1 = normal).
const SAMPLE_PACE: Record<RhythmName, { rate: number; pitch: number }> = {
  conversational: { rate: 1, pitch: 1 },
  curious: { rate: 0.95, pitch: 1.15 },
  storytelling: { rate: 0.85, pitch: 0.95 },
  excited: { rate: 1.15, pitch: 1.3 },
  calm: { rate: 0.8, pitch: 0.9 },
};

export function samplePace(rhythm: RhythmName) {
  return SAMPLE_PACE[rhythm];
}

const DEFAULT_GAP_MS = 300;
const MAX_GAP_MS = 3000;
const MIN_SPEED = 0.5;
const MAX_SPEED = 2;
const MAX_TEXT = 1000;

export function defaultVoice(): VoiceSetup {
  const rhythms = Object.fromEntries(RHYTHMS.map((r) => [r.id, { refText: '', speed: r.speed }])) as Record<RhythmName, RhythmVoice>;
  return { gap: DEFAULT_GAP_MS, rhythms };
}

// Voice settings from disk or the browser, with defaults for anything missing.
export function parseVoice(value: unknown): VoiceSetup {
  const base = defaultVoice();
  if (!value || typeof value !== 'object') { return base; }
  const v = value as { gap?: unknown; rhythms?: Record<string, Partial<RhythmVoice>> };
  const gap = typeof v.gap === 'number' && v.gap >= 0 && v.gap <= MAX_GAP_MS ? v.gap : base.gap;
  for (const { id } of RHYTHMS) {
    const r = v.rhythms?.[id];
    if (!r) { continue; }
    const speed = r.speed ?? base.rhythms[id].speed;
    if (typeof speed !== 'number' || speed < MIN_SPEED || speed > MAX_SPEED) { throw new Error(`Speed must be between ${MIN_SPEED} and ${MAX_SPEED}`); }
    if (r.refText !== undefined && (typeof r.refText !== 'string' || r.refText.length > MAX_TEXT)) { throw new Error('Reference text is too long'); }
    base.rhythms[id] = {
      refText: r.refText ?? '', speed,
      ...(typeof r.refId === 'string' ? { refId: r.refId } : {}),
      ...(typeof r.refName === 'string' ? { refName: r.refName.slice(0, 120) } : {}),
    };
  }
  return { gap, rhythms: base.rhythms };
}

// "Why? It began in 1867. Wow!" -> ["Why?", "It began in 1867.", "Wow!"]
export function splitSentences(text: string): string[] {
  return (text.match(/[^.!?…]+[.!?…]+["')\]]*|[^.!?…]+$/g) ?? []).map((s) => s.trim()).filter(Boolean);
}

// A first guess from the wording; the user can change it.
export function guessRhythm(sentence: string): RhythmName {
  const s = sentence.trim();
  if (s.endsWith('?')) { return Rhythm.Curious; }
  if (s.endsWith('!')) { return Rhythm.Excited; }
  if (/^(to understand|let's|let us|imagine|think of)\b|\bwe need to\b/i.test(s)) { return Rhythm.Calm; }
  if (/\b(1[0-9]{3}|20[0-9]{2})\b|\b(started|began|long ago|back in|years ago|once)\b/i.test(s)) { return Rhythm.Storytelling; }
  return Rhythm.Conversational;
}

// Sentences of the script; unchanged sentences keep their rhythm and clip.
export function syncLines(narration: string, lines: VoiceLine[] = []): VoiceLine[] {
  const unused = [...lines];
  return splitSentences(narration).map((text) => {
    const at = unused.findIndex((l) => l.text === text);
    if (at >= 0) { return unused.splice(at, 1)[0]; }
    return { text, rhythm: guessRhythm(text) };
  });
}

// What a clip is made from; a different key means the clip is out of date.
export function lineKey(line: VoiceLine, voice: VoiceSetup): string {
  const r = voice.rhythms[line.rhythm];
  return JSON.stringify([line.text, line.rhythm, r.refId ?? '', r.refText, r.speed]);
}

export function staleLines(lines: VoiceLine[], voice: VoiceSetup): number[] {
  return lines.flatMap((l, i) => l.clip && l.clipKey === lineKey(l, voice) ? [] : [i]);
}

// What a voice run must do: sentences without an up-to-date clip, and the
// rhythms among them that have no reference recording yet.
export function voicePlan(lines: VoiceLine[], voice: VoiceSetup): { todo: number[]; missing: RhythmName[] } {
  const todo = staleLines(lines, voice);
  const missing = [...new Set(todo.map((i) => lines[i].rhythm))].filter((r) => !voice.rhythms[r].refId);
  return { todo, missing };
}

// "Use in scene": the joined voice becomes the narration, CC lines follow the
// clip lengths, and the scene grows if the voice is longer.
export function sceneWithVoice(scene: Scene, lines: VoiceLine[], audio: SceneAudio, gap: number): Scene {
  const next: Scene = { ...scene, lines, audio: { ...audio, volume: scene.audio?.volume ?? 1 }, subtitles: linesToCues(lines, gap) };
  return { ...next, duration: Math.max(sceneDuration(next), fitScene(next).duration ?? 0) };
}

// CC lines timed from the real clip lengths, joined with `gap` ms between clips.
export function linesToCues(lines: VoiceLine[], gap: number): Cue[] {
  let offset = 0;
  return lines.flatMap((l) => {
    if (!l.clip) { return []; }
    const cues = scriptCues(l.text, l.clip.duration).map((c) => ({ ...c, start: c.start + offset, end: c.end + offset }));
    offset += l.clip.duration + gap;
    return cues;
  });
}

// Voice library: several named voices, each with its own rhythm references.
const FIRST_VOICE = 'My voice';
// Fixed id for the first voice, so projects keep pointing at it across reloads.
const FIRST_ID = 'my-voice';
const MAX_VOICES = 50;
const MAX_NAME = 80;

function profile(name: string, setup: VoiceSetup = defaultVoice(), id: string = crypto.randomUUID()): VoiceProfile {
  return { id, name, ...setup };
}

// The library from disk. An old single setup becomes the first voice; never empty.
export function parseVoiceLibrary(value: unknown): VoiceLibrary {
  const v = value as { profiles?: unknown } | null;
  if (!v || !Array.isArray(v.profiles)) { return { profiles: [profile(FIRST_VOICE, parseVoice(value), FIRST_ID)] }; }
  const profiles = v.profiles.slice(0, MAX_VOICES).map((raw, i) => {
    const p = (raw ?? {}) as { id?: unknown; name?: unknown };
    const id = typeof p.id === 'string' && p.id ? p.id.slice(0, 100) : crypto.randomUUID();
    const name = typeof p.name === 'string' && p.name.trim() ? p.name.slice(0, MAX_NAME) : `Voice ${i + 1}`;
    return profile(name, parseVoice(raw), id);
  });
  return { profiles: profiles.length ? profiles : [profile(FIRST_VOICE, defaultVoice(), FIRST_ID)] };
}

// The project's voice, or the first one if it has none or it was deleted.
export function voiceFor(library: VoiceLibrary, id: string | undefined): VoiceProfile {
  return library.profiles.find((p) => p.id === id) ?? library.profiles[0];
}

export function addVoice(library: VoiceLibrary, name: string): VoiceLibrary {
  return { profiles: [...library.profiles, profile(name)] };
}

export function copyVoice(library: VoiceLibrary, id: string): VoiceLibrary {
  const source = voiceFor(library, id);
  return { profiles: [...library.profiles, profile(`${source.name} copy`, { gap: source.gap, rhythms: structuredClone(source.rhythms) })] };
}

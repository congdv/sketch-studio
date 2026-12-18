export type Point = [number, number];

export type SoundKind = 'pencil' | 'pop' | 'whoosh' | 'boop' | 'swoosh';
export type SoundChoice = 'auto' | 'off' | SoundKind;
export interface ShapeSound { choice: SoundChoice; volume: number }
export interface SoundEffects { enabled: boolean; volume: number }

export interface ElementAnimation {
  entrance: 'draw' | 'fade' | 'grow' | 'pop' | 'slide' | 'none';
  start: number;
  duration: number;
  motion: 'none' | 'sway' | 'pulse' | 'spin';
  amount: number;
  period: number;
  // Optional way out: starts at exitStart (scene time, ms) and takes exitDuration.
  exit?: 'none' | 'fade' | 'shrink' | 'slide' | 'erase';
  exitStart?: number;
  exitDuration?: number;
  // One-off attention grab while shown (scene time, ms).
  emphasis?: Emphasis;
  // Glide from where it's drawn to there + by (px), e.g. a migration arrow's traveller.
  move?: Move;
  // Bend into another outline (MorphShape) over the window, then stay as it.
  morph?: Morph;
}

// A stretch of scene time, in ms from the scene start.
export interface TimeWindow { start: number; duration: number }

export type EmphasisKind = 'shake' | 'wiggle' | 'jump' | 'zoom';
export interface Emphasis extends TimeWindow { kind: EmphasisKind }
export interface Move extends TimeWindow { by: Point }
export interface Morph extends TimeWindow { to: MorphShape }

export interface SceneAudio {
  id: string;
  duration: number;
  name: string;
  // clone: generated from the user's own reference voice (local F5-TTS).
  source: 'upload' | 'recording' | 'openai' | 'local' | 'music' | 'clone';
  volume: number;
}

export interface SceneSound extends SceneAudio {
  start: number;
}

export interface BackgroundMusic extends SceneAudio {
  loop: boolean;
  fadeIn: number;
  fadeOut: number;
}

// rough.js fill patterns; undefined means solid.
export type FillStyle = 'hachure' | 'solid' | 'zigzag' | 'cross-hatch' | 'dots' | 'dashed' | 'zigzag-line';

// What the outline is drawn with (see ink.ts); undefined means sketch.
export type PenName = 'sketch' | 'ink';

interface Style {
  sound?: ShapeSound;
  animation?: ElementAnimation;
  // Parts with the same group name are selected and edited together.
  group?: string;
  // Hidden while editing only; playback and export still draw it.
  hidden?: boolean;
  stroke?: string;
  fill?: string;
  fillStyle?: FillStyle;
  // Hatch line direction (degrees) and spacing.
  hachureAngle?: number;
  hachureGap?: number;
  width?: number;
  rough?: number;
  pen?: PenName;
}

export type RectEl = Style & { type: "rect"; x: number; y: number; w: number; h: number };
export type EllipseEl = Style & { type: "ellipse"; cx: number; cy: number; w: number; h: number };
export type PolygonEl = Style & { type: "polygon"; points: Point[] };
export type LineEl = Style & { type: "line"; x1: number; y1: number; x2: number; y2: number };
export type PathEl = Style & { type: "path"; points: Point[] };
export type ArrowEl = Style & { type: "arrow"; from: Point; to: Point };
export type TextEl = {
  sound?: ShapeSound;
  animation?: ElementAnimation;
  group?: string;
  hidden?: boolean;
  type: "text";
  x: number;
  y: number;
  text: string;
  size?: number;
  weight?: number;
  color?: string;
};

// Shapes with an outline that can be morphed into, stored without timing.
type Bare<T> = T extends unknown ? Omit<T, 'animation' | 'hidden' | 'group'> : never;
export type MorphShape = Bare<RectEl | EllipseEl | PolygonEl | PathEl | LineEl>;

export type ShapeElement = RectEl | EllipseEl | PolygonEl | LineEl | PathEl | ArrowEl | TextEl;
export type ElementType = ShapeElement["type"];

export interface DrawingComponent {
  sound?: ShapeSound;
  animation?: ElementAnimation;
  id: string;
  name: string;
  size: [number, number];
  elements: ShapeElement[];
}

export interface GroupEl extends DrawingComponent {
  type: 'group';
  componentId: string;
  // Edited on its own: library changes no longer reach this copy.
  detached?: boolean;
  // Hidden while editing only, like a shape.
  hidden?: boolean;
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

// Built-in stick figure (see figure.ts): feet on (x, y), poses played by actions.
export type FigurePose = 'stand' | 'walk' | 'point' | 'wave' | 'nod' | 'shrug' | 'cheer';
export interface FigureAction extends TimeWindow { pose: FigurePose }
export type FigureEl = {
  sound?: ShapeSound;
  animation?: ElementAnimation;
  hidden?: boolean;
  type: 'figure';
  x: number;
  y: number;
  height: number;
  facing?: 'left' | 'right';
  stroke?: string;
  width?: number;
  rough?: number;
  actions: FigureAction[];
};

export type SceneElement = ShapeElement | GroupEl | FigureEl;

// Speaking style of a cloned-voice sentence; each rhythm has its own reference clip.
export type Rhythm = 'conversational' | 'curious' | 'storytelling' | 'excited' | 'calm';

// One narration sentence with its rhythm and, once generated, its clip.
// clipKey records what the clip was made from, to tell when it is out of date.
export interface VoiceLine { text: string; rhythm: Rhythm; clip?: { id: string; duration: number }; clipKey?: string }

// The user's cloned voice: a reference clip (and its exact words) per rhythm.
export interface RhythmVoice { refId?: string; refName?: string; refText: string; speed: number }
export interface VoiceSetup { gap: number; rhythms: Record<Rhythm, RhythmVoice> }
// A named voice in the library; each project picks one.
export interface VoiceProfile extends VoiceSetup { id: string; name: string }
export interface VoiceLibrary { profiles: VoiceProfile[] }

// One closed-caption line, ms from the scene start.
export interface Cue { start: number; end: number; text: string }

export interface Scene {
  sounds?: SceneSound[];
  caption: string;
  title?: string;
  narration?: string;
  // Closed captions of the narration.
  subtitles?: Cue[];
  // Cloned-voice sentences of the narration (Voice editor).
  lines?: VoiceLine[];
  duration?: number;
  audio?: SceneAudio;
  // Keep the previous scene's drawing and only add this scene's elements.
  inherit?: boolean;
  hold?: number;
  // Zoom and pan views over the scene time (see camera.ts).
  camera?: CameraKey[];
  elements: SceneElement[];
}

// One camera view: centre (x, y) on the page, zoom (1 = whole page), at scene time (ms).
export interface CameraKey { at: number; x: number; y: number; zoom: number }

// How captions and CC lines look, for the whole project.
export interface CaptionStyle {
  look?: 'paper' | 'dark' | 'outline' | 'highlight';
  size?: 'small' | 'medium' | 'large';
  place?: 'bottom' | 'middle' | 'top';
  color?: string;
  // Box colour; the marker colour for highlight, the edge colour for outline.
  background?: string;
}

export interface Project {
  soundEffects?: SoundEffects;
  captionStyle?: CaptionStyle;
  // Show closed captions in the video (default on).
  cc?: boolean;
  // Voice from the voice library used in the Voice editor (default: the first one).
  voiceId?: string;
  music?: BackgroundMusic;
  componentAnimation?: ElementAnimation;
  componentSound?: ShapeSound;
  id: string;
  name: string;
  size: [number, number];
  paper?: 'plain' | 'grid';
  scenes: Scene[];
}

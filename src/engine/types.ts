export type Point = [number, number];

export interface ElementAnimation {
  entrance: 'draw' | 'fade' | 'grow' | 'slide' | 'none';
  start: number;
  duration: number;
  motion: 'none' | 'sway' | 'pulse' | 'spin';
  amount: number;
  period: number;
  // Optional way out: starts at exitStart (scene time, ms) and takes exitDuration.
  exit?: 'none' | 'fade' | 'shrink' | 'slide';
  exitStart?: number;
  exitDuration?: number;
}

export interface SceneAudio {
  id: string;
  duration: number;
  name: string;
  // clone: generated from the user's own reference voice (local F5-TTS).
  source: 'upload' | 'recording' | 'openai' | 'local' | 'music' | 'clone';
  volume: number;
}

export interface BackgroundMusic extends SceneAudio {
  loop: boolean;
  fadeIn: number;
  fadeOut: number;
}

// rough.js fill patterns; undefined means solid.
export type FillStyle = 'hachure' | 'solid' | 'zigzag' | 'cross-hatch' | 'dots' | 'dashed' | 'zigzag-line';

interface Style {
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
}

export type RectEl = Style & { type: "rect"; x: number; y: number; w: number; h: number };
export type EllipseEl = Style & { type: "ellipse"; cx: number; cy: number; w: number; h: number };
export type PolygonEl = Style & { type: "polygon"; points: Point[] };
export type LineEl = Style & { type: "line"; x1: number; y1: number; x2: number; y2: number };
export type PathEl = Style & { type: "path"; points: Point[] };
export type ArrowEl = Style & { type: "arrow"; from: Point; to: Point };
export type TextEl = {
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

export type ShapeElement = RectEl | EllipseEl | PolygonEl | LineEl | PathEl | ArrowEl | TextEl;
export type ElementType = ShapeElement["type"];

export interface DrawingComponent {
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

export type SceneElement = ShapeElement | GroupEl;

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
  elements: SceneElement[];
}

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
  captionStyle?: CaptionStyle;
  // Show closed captions in the video (default on).
  cc?: boolean;
  // Voice from the voice library used in the Voice editor (default: the first one).
  voiceId?: string;
  music?: BackgroundMusic;
  componentAnimation?: ElementAnimation;
  id: string;
  name: string;
  size: [number, number];
  paper?: 'plain' | 'grid';
  scenes: Scene[];
}

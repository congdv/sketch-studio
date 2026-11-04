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
  source: 'upload' | 'recording' | 'openai' | 'local' | 'music';
  volume: number;
}

export interface BackgroundMusic extends SceneAudio {
  loop: boolean;
  fadeIn: number;
  fadeOut: number;
}

interface Style {
  animation?: ElementAnimation;
  // Parts with the same group name are selected and edited together.
  group?: string;
  stroke?: string;
  fill?: string;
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
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

export type SceneElement = ShapeElement | GroupEl;

// One closed-caption line, ms from the scene start.
export interface Cue { start: number; end: number; text: string }

export interface Scene {
  caption: string;
  title?: string;
  narration?: string;
  // Closed captions of the narration.
  subtitles?: Cue[];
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
  music?: BackgroundMusic;
  componentAnimation?: ElementAnimation;
  id: string;
  name: string;
  size: [number, number];
  paper?: 'plain' | 'grid';
  scenes: Scene[];
}

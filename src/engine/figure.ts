import type { FigureAction, FigureEl, FigurePose, Point } from './types.ts';
import type { Bounds } from './geometry.ts';
import { parseAnimation } from './animation.ts';
import { parseShapeSound } from './soundSettings.ts';

// Built-in stick figure. Feet stand on (x, y); it is `height` tall and faces right
// unless facing is 'left'. Actions play poses over scene time; between them it stands.
//
//        O        head
//      --|--      arms: shoulder ─ elbow ─ hand
//        |        torso: neck ─ hip
//       / \       legs: hip ─ knee ─ foot
//
// Angles are degrees from straight down; positive swings toward the way it faces.

export const FIGURE_POSES: FigurePose[] = ['stand', 'walk', 'point', 'wave', 'nod', 'shrug', 'cheer'];

// Proportions, as parts of the height.
const HEAD_R = 0.09;
const NECK_Y = 0.76;
const SHOULDER_Y = 0.71;
const HIP_Y = 0.45;
const UPPER_ARM = 0.16;
const LOWER_ARM = 0.15;
const UPPER_LEG = 0.23;
const LOWER_LEG = 0.22;
const HALF_WIDTH = 0.32;

// Pose changes ease in and out over this long.
const BLEND_MS = 250;
const WALK_STEP_MS = 800;
const WAVE_MS = 700;
const NOD_MS = 1000;
const SHRUG_TILT_MS = 1200;
const CHEER_MS = 600;

type Limb = [number, number];
interface Angles { armF: Limb; armB: Limb; legF: Limb; legB: Limb; head: number }

export interface Skeleton {
  head: { cx: number; cy: number; r: number };
  torso: [Point, Point];
  // Front arm, back arm, front leg, back leg: each [joint, elbow/knee, hand/foot].
  limbs: [Point, Point, Point][];
}

const STAND: Angles = { armF: [12, -5], armB: [-12, 5], legF: [7, 0], legB: [-7, 0], head: 0 };
const wave = (t: number, ms: number) => Math.sin(t / ms * Math.PI * 2);

// Angles of a pose, `t` ms into its action.
function poseAngles(pose: FigurePose, t: number): Angles {
  switch (pose) {
    case 'stand': return STAND;
    case 'walk': {
      const s = wave(t, WALK_STEP_MS);
      return { armF: [-20 * s, 15], armB: [20 * s, 15], legF: [24 * s, -18 * Math.max(0, -s)], legB: [-24 * s, -18 * Math.max(0, s)], head: 0 };
    }
    case 'point': return { ...STAND, armF: [90, 0] };
    case 'wave': return { ...STAND, armF: [120, 45 + 25 * wave(t, WAVE_MS)] };
    case 'nod': return { ...STAND, head: 16 * Math.max(0, wave(t, NOD_MS)) };
    case 'shrug': return { ...STAND, armF: [35, 110], armB: [-35, -110], head: 10 * wave(t, SHRUG_TILT_MS) };
    case 'cheer': return { ...STAND, armF: [135, 15 + 10 * wave(t, CHEER_MS)], armB: [-135, -15 - 10 * wave(t, CHEER_MS)] };
  }
}

function active(f: FigureEl, time: number): FigureAction | undefined {
  return f.actions.find((a) => time >= a.start && time < a.start + a.duration);
}

export function figurePose(f: FigureEl, time: number): FigurePose {
  return active(f, time)?.pose ?? 'stand';
}

const mix = (a: number, b: number, w: number) => a + (b - a) * w;
const mixLimb = (a: Limb, b: Limb, w: number): Limb => [mix(a[0], b[0], w), mix(a[1], b[1], w)];

// Pose at a scene time, eased in from standing and back out at the ends of its action.
function anglesAt(f: FigureEl, time: number): Angles {
  const action = active(f, time);
  if (!action) { return STAND; }
  const local = time - action.start;
  const w = Math.min(1, local / BLEND_MS, (action.duration - local) / BLEND_MS);
  const to = poseAngles(action.pose, local);
  return { armF: mixLimb(STAND.armF, to.armF, w), armB: mixLimb(STAND.armB, to.armB, w),
    legF: mixLimb(STAND.legF, to.legF, w), legB: mixLimb(STAND.legB, to.legB, w), head: mix(STAND.head, to.head, w) };
}

export function figureSkeleton(f: FigureEl, time: number): Skeleton {
  const h = f.height;
  const dir = f.facing === 'left' ? -1 : 1;
  const a = anglesAt(f, time);
  const at = (from: Point, deg: number, length: number): Point => {
    const r = deg * Math.PI / 180;
    return [from[0] + dir * Math.sin(r) * length * h, from[1] + Math.cos(r) * length * h];
  };
  const limb = (joint: Point, [upper, lower]: Limb, l1: number, l2: number): [Point, Point, Point] => {
    const bend = at(joint, upper, l1);
    return [joint, bend, at(bend, upper + lower, l2)];
  };

  const neck: Point = [f.x, f.y - NECK_Y * h];
  const hip: Point = [f.x, f.y - HIP_Y * h];
  const shoulder: Point = [f.x, f.y - SHOULDER_Y * h];
  // Head sits on the neck and tips forward to nod.
  const headUp = (HEAD_R + 0.03) * h;
  const tilt = a.head * Math.PI / 180;
  return {
    head: { cx: neck[0] + dir * Math.sin(tilt) * headUp, cy: neck[1] - Math.cos(tilt) * headUp, r: HEAD_R * h },
    torso: [neck, hip],
    limbs: [limb(shoulder, a.armF, UPPER_ARM, LOWER_ARM), limb(shoulder, a.armB, UPPER_ARM, LOWER_ARM),
      limb(hip, a.legF, UPPER_LEG, LOWER_LEG), limb(hip, a.legB, UPPER_LEG, LOWER_LEG)],
  };
}

// Fixed box for editing and checks: wide enough for any pose's arms.
export function figureBounds(f: FigureEl): Bounds {
  return { x: f.x - HALF_WIDTH * f.height, y: f.y - f.height, w: HALF_WIDTH * 2 * f.height, h: f.height };
}

const MIN_HEIGHT = 20;
const MAX_HEIGHT = 2000;
const MAX_COORD = 10000;
const MAX_ACTIONS = 40;
const MAX_MS = 180000;

export function parseFigure(value: unknown): FigureEl {
  const f = value as FigureEl;
  if (!f || f.type !== 'figure' || ![f.x, f.y, f.height].every(Number.isFinite)) { throw new Error('Figure needs numbers: x, y, height'); }
  if (Math.abs(f.x) > MAX_COORD || Math.abs(f.y) > MAX_COORD || f.height < MIN_HEIGHT || f.height > MAX_HEIGHT) { throw new Error('Figure is out of range'); }
  if (f.facing !== undefined && f.facing !== 'left' && f.facing !== 'right') { throw new Error('Figure faces left or right'); }
  if (f.stroke !== undefined && typeof f.stroke !== 'string') { throw new Error('Figure colour must be text'); }
  if (f.width !== undefined && (!Number.isFinite(f.width) || f.width < 0 || f.width > 100)) { throw new Error('Figure line width is out of range'); }
  if (f.rough !== undefined && (!Number.isFinite(f.rough) || f.rough < 0 || f.rough > 10)) { throw new Error('Figure roughness is out of range'); }
  if (!Array.isArray(f.actions) || f.actions.length > MAX_ACTIONS) { throw new Error(`Figure actions must be a list of up to ${MAX_ACTIONS}`); }
  const actions = f.actions.map((a) => {
    if (!a || !FIGURE_POSES.includes(a.pose)) { throw new Error(`Unknown figure pose; use ${FIGURE_POSES.join(', ')}`); }
    if (![a.start, a.duration].every(Number.isFinite) || a.start < 0 || a.start > MAX_MS || a.duration < 1 || a.duration > MAX_MS) {
      throw new Error('Figure action timing is out of range');
    }
    return { pose: a.pose, start: a.start, duration: a.duration };
  });
  const animation = parseAnimation(f.animation);
  const sound = parseShapeSound(f.sound);
  return {
    type: 'figure', x: f.x, y: f.y, height: f.height, actions,
    ...(sound ? { sound } : {}),
    ...(f.facing ? { facing: f.facing } : {}),
    ...(f.stroke === undefined ? {} : { stroke: f.stroke }),
    ...(f.width === undefined ? {} : { width: f.width }),
    ...(f.rough === undefined ? {} : { rough: f.rough }),
    ...(f.hidden === true ? { hidden: true } : {}),
    ...(animation ? { animation } : {}),
  };
}

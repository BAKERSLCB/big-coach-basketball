// src/match/hoops/view/art/hooper/poses.ts — how a basketball player moves. An action is
// a few key poses (hips, spine, hands, feet and the ball) solved into joints: knees and
// elbows are found from where the feet and hands are, so a hand on the ball stays on the
// ball. Frames between keys blend the joints. Running is the rugby players' own stride
// (labs/art/chibi/stride.ts), with the arms free or one of them dribbling.
//
// Units are drawing texels, four to a match pixel; y down; he faces right. The body is
// the rugby build: hips 50 up, collar 39 above them, a 60-texel head above that.
import { bitePose, chestGrip, driveKey, driveReach, liftArc, raiseShot, runnerFinish, shotKey } from './offensiveStyle';
import { cradleElbow, keepFold, weightPose } from './weightPose';
import type { Brows } from '../../../../../art/playerExpression';
import { gestureFor } from '../../../../../art/playerResponse';
import { actionPose } from './actionStyle';
import { dribbleTurn, handlePose } from './handleStyle';
import { signalPose } from './signal';
import { stridePose, uprightStride } from './strideStyle';
import { sum, type P } from '../../../../../labs/art/chibi/ink';
import type { ChibiLook } from '../../../../../labs/art/chibi/identity';
import type { Leg } from '../../../../../labs/art/chibi/limbs';
import { carryStride } from '../../../../../labs/art/chibi/stride';
import { CENTRE as RUGBY_CENTRE, FOOT as RUGBY_FOOT } from '../../../../../art/prototype/player';
import { swatPose } from './swat';
import { dunking, FRAMES, holding, reel, rimStroke, screenAction, TIP_TOUCH, type ScreenAnim, type HooperPicture, type HoopsAnim, type Challenge, type Slide, type View } from './picture';

/** The drawing: room to stretch both arms and the ball over the biggest man's head. */
export const WIDTH = 224;
export const HEIGHT = 240;
/** Where he stands: the middle of the frame and the floor under his soles. */
export const CENTRE = 112;
export const FLOOR = 220;

export type HandShape = 'fist' | 'palm' | 'open' | 'guard' | 'point' | 'thumb';
export interface Arm {
  shoulder: P;
  elbow: P;
  wrist: P;
  hand: HandShape;
  /** Which way the fingers point, degrees clockwise from along the screen. */
  aim: number;
  /** Behind the body, over the singlet, or over the head and the ball as well. */
  layer: 'behind' | 'over' | 'top';
}
export interface Pose {
  hip: P;
  neck: P;
  near: Leg;
  far: Leg;
  nearArm: Arm;
  farArm: Arm;
  /** Where the ball is while he has it, and how far round it has turned. */
  ball: P;
  spin: number;
  twist: number;
  tilt: number;
  headAngle: number;
  headLift: number;
  hairSway: number;
  brows?: Brows;
  mouth?: ChibiLook['restingMouth'];
}

type Foot = readonly [x: number, lift: number, angle: number];
interface Hand {
  /** From his own shoulder, or `ball`: gripping it, offset from its middle. */
  to: P | 'ball';
  grip?: P;
  /** The way the elbow points. */
  bend?: P;
  /** Half the arm's length: shorter hangs straighter. */
  half?: number;
  hand?: HandShape;
  /** Degrees the wrist bends from the line of the forearm, or the way the fingers point whatever the arm does. */
  flex?: number;
  aim?: number;
  layer?: Arm['layer'];
}
export interface Key {
  /** In a square stance both knees track out over the shoes. */
  square?: boolean;
  /** Sat with his hips this far off the floor, whatever his height. */
  sat?: number;
  /** Hips down (+) and along, the collar ahead of the hips, the spine's stretch. */
  dip?: number;
  shift?: number;
  lean?: number;
  stretch?: number;
  tilt?: number;
  head?: number;
  nod?: number;
  near?: Foot;
  far?: Foot;
  nearArm: Hand;
  farArm: Hand;
  /** From the collar. */
  ball?: P;
  spin?: number;
  mouth?: ChibiLook['restingMouth'];
}

const girth = (a: ChibiLook): number => (a.build === 'stocky' ? 4 : a.build === 'lean' ? -2 : 0);
const mid = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const mixNum = (a: number, b: number, t: number): number => a + (b - a) * t;

/** The way a forearm points, degrees. */
const along = (elbow: P, wrist: P): number => (Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]) * 180) / Math.PI;

/** The joint between two ends, bent toward `way` (less when `turn` hides the bend); a limb asked to reach further than it is long stretches. */
function joint(from: P, to: P, half: number, way: P, turn = 1): P {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const d = Math.max(0.01, Math.hypot(dx, dy));
  const out = turn * Math.sqrt(Math.max(0, half * half - (d * d) / 4));
  const sign = -dy * way[0] + dx * way[1] >= 0 ? 1 : -1;
  return [(from[0] + to[0]) / 2 + (sign * out * -dy) / d, (from[1] + to[1]) / 2 + (sign * out * dx) / d];
}

const HANG_NEAR: Hand = { to: [-5, 31], hand: 'fist', half: 16.4 };
const HANG_FAR: Hand = { to: [8, 32], hand: 'fist', layer: 'behind', half: 17 };
const STAND_NEAR: Foot = [-16, 0, 0];
const STAND_FAR: Foot = [16, 0, 0];

/** Solve a key pose into joints for this body and this way of turning. */
export function solve(a: ChibiLook, view: View, k: Key): Pose {
  const w = girth(a);
  const back = view === 'back';
  const side = view === 'side';
  const hip: P = [CENTRE + (k.shift ?? 0), k.sat !== undefined ? FLOOR - k.sat : FLOOR - 50 - 2 * a.stature + (k.dip ?? 0)];
  const neck = sum(hip, k.lean ?? 3, -39 - (k.stretch ?? 0));
  const roll = k.tilt ?? 0;
  const shoulder = (near: boolean): P => sum(neck, near ? (side ? -8 : -19 - w) : side ? 9 : 18 + w, 10 + (near ? -1 : 1) * roll * 0.3);
  const shin = 19.5 + a.stature * 0.5;
  const leg = (near: boolean): Leg => {
    const [x, lift, angle] = (near ? k.near : k.far) ?? (near ? STAND_NEAR : STAND_FAR);
    const h = sum(hip, (near ? -1 : 1) * (8 + 0.5 * w), 1);
    const ankle: P = [CENTRE + (k.shift ?? 0) + x + Math.sign(x) * w * 0.5, FLOOR - (near ? 11 : 13) - lift];
    const wide = back || (k.square && !side);
    return { ...(back && { rear: true as const }), hip: h, knee: joint(h, ankle, shin, [wide ? Math.sign(x || 1) : 1, wide ? -0.2 : 0], wide ? 0.5 : 1), ankle, angle };
  };
  const ball = sum(neck, ...(k.ball ?? ([4, 24] as P)));
  const arm = (near: boolean): Arm => {
    const h = near ? k.nearArm : k.farArm;
    const s = shoulder(near);
    const wrist = h.to === 'ball' ? sum(ball, ...(h.grip ?? (near ? [-13, 6] : [13, 4]))) : sum(s, ...h.to);
    // Even a stretched arm keeps a little of its bend.
    const half = h.half ?? Math.max(20.5, 0.53 * Math.hypot(wrist[0] - s[0], wrist[1] - s[1]));
    const elbow = joint(s, wrist, half, h.bend ?? [near ? -0.6 : 0.6, 1]);
    return { shoulder: s, elbow, wrist, hand: h.hand ?? 'palm', aim: h.aim ?? along(elbow, wrist) + (h.flex ?? 0), layer: h.layer ?? (back ? 'behind' : near ? 'top' : 'over') };
  };
  return {
    hip, neck, near: leg(true), far: leg(false), nearArm: arm(true), farArm: arm(false), ball, spin: k.spin ?? 0.5,
    twist: 0, tilt: roll, headAngle: k.head ?? 0, headLift: k.nod ?? 0, hairSway: 0, ...(k.mouth && { mouth: k.mouth }),
  };
}

function blendLeg(a: Leg, b: Leg, t: number): Leg {
  return { ...a, hip: mid(a.hip, b.hip, t), knee: mid(a.knee, b.knee, t), ankle: mid(a.ankle, b.ankle, t), angle: mixNum(a.angle, b.angle, t) };
}
function blendArm(a: Arm, b: Arm, t: number): Arm {
  const nearer = t < 0.5 ? a : b;
  const turn = ((((b.aim - a.aim) % 360) + 540) % 360) - 180;
  return { ...nearer, shoulder: mid(a.shoulder, b.shoulder, t), elbow: mid(a.elbow, b.elbow, t), wrist: mid(a.wrist, b.wrist, t), aim: a.aim + turn * t };
}

/** Turn a limb through the shorter arc without shrinking it halfway. */
function swingSegment(from: P, to: P, a: P, b: P, origin: P, t: number): P {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const x = b[0] - a[0], y = b[1] - a[1];
  const angle = Math.atan2(dy, dx) + t * Math.atan2(dx * y - dy * x, dx * x + dy * y);
  const length = mixNum(Math.hypot(dx, dy), Math.hypot(x, y), t);
  return sum(origin, Math.cos(angle) * length, Math.sin(angle) * length);
}

function swingArm(start: Arm, end: Arm, t: number): Arm {
  const arm = blendArm(start, end, t);
  arm.elbow = swingSegment(start.shoulder, start.elbow, end.shoulder, end.elbow, arm.shoulder, t);
  arm.wrist = swingSegment(start.elbow, start.wrist, end.elbow, end.wrist, arm.elbow, t);
  return arm;
}

/** Joints part of the way from one pose to the next. */
function blend(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const nearer = t < 0.5 ? a : b;
  return {
    ...nearer, hip: mid(a.hip, b.hip, t), neck: mid(a.neck, b.neck, t), near: blendLeg(a.near, b.near, t), far: blendLeg(a.far, b.far, t),
    nearArm: blendArm(a.nearArm, b.nearArm, t), farArm: blendArm(a.farArm, b.farArm, t), ball: mid(a.ball, b.ball, t), spin: mixNum(a.spin, b.spin, t),
    tilt: mixNum(a.tilt, b.tilt, t), headAngle: mixNum(a.headAngle, b.headAngle, t), headLift: mixNum(a.headLift, b.headLift, t),
  };
}

/** Where each action's frames fall along its key poses. */
const TIMING: Readonly<Partial<Record<HoopsAnim, readonly number[]>>> = {
  idle: [0, 0.5, 1, 0.5],
  receive: [0, 0.55, 1, 2, 2.5, 3, 4],
  hold: [0, 0.5, 1, 0.5],
  pass: [0, 0.6, 1, 2, 3, 4],
  jumpShot: [0, 0.5, 1, 1.55, 2, 3, 4, 5],
  layup: [0, 0.5, 1, 1.6, 2, 3, 4, 5],
  dunk: [0, 1, 1.6, 2, 2.6, 3, 4, 5, 6],
  rebound: [0, 0.5, 1, 2, 3, 4, 5],
  contest: [0, 0.6, 1, 2, 2.6, 3],
  steal: [0, 0.6, 1, 2, 2.6, 3],
  celebrate: [0, 0.5, 1, 0.5, 2, 2.5, 3, 2.5],
  dunkOne: [0, 1, 2, 2.5, 3],
  dunkTwo: [0, 1, 2, 2.5, 3],
  dunkMill: [0, 1, 2, 3, 4, 5, 6, 6.5, 7],
  dunkLegs: [0, 1, 2, 3, 4, 5, 5.5, 6],
  dunkBack: [0, 1, 2, 2.5, 3],
  dunkHang: [0, 1, 1.5, 2, 2.5, 3, 4, 4.5],
  lob: [0, 1, 2, 3],
  cower: [0, 1],
  floored: [0, 1, 2, 3],
  nod: [0, 1, 2],
  swagger: [0, 1, 2, 3, 4, 5, 6, 7],
  spent: [0, 0.5, 1, 0.5],
  lane: [0, 1, 2, 3],
  seat: [0, 1, 2, 3],
};

/** The key poses of each action, for one view. `v` picks a number by view: front, side, back. */
function keys(anim: HoopsAnim, view: View, stature: number, form: ChibiLook['shotForm'], swipe?: HooperPicture['swipe'], contact?: HooperPicture['contact']): readonly Key[] {
  const at = view === 'front' ? 0 : view === 'side' ? 1 : 2;
  const v = (front: number, side: number, back: number): number => [front, side, back][at]!;
  const back = view === 'back';
  const behind: Arm['layer'] = 'behind';
  // Two hands on the ball: the near hand under and behind it, the far one on its other side.
  const nearBall: Hand = { to: 'ball', grip: [-17, 6], aim: -12 };
  const farBall: Hand = { to: 'ball', grip: [18, 1], bend: [0.7, 1], aim: 172 };
  // Up beside the head: elbows out, clear of the face.
  const nearUp = (to: P, hand: HandShape = 'open'): Hand => ({ to, hand, bend: [-1, 0.1] });
  const farUp = (to: P, hand: HandShape = 'open'): Hand => ({ to, hand, bend: [1, 0.1], layer: behind });
  const nearHigh: Hand = { to: 'ball', grip: [-13, 12], bend: [-1, 0.1], aim: -66 };
  const farHigh: Hand = { to: 'ball', grip: [15, 11], bend: [1, 0.1], aim: -112, layer: behind };
  /** Over the top of the ring with the arm driving down through it. */
  const slam = (k: Key): Key => ({ dip: -1, lean: 15, tilt: v(9, 10, 0), head: v(6, 6, 0), ball: [v(50, 54, 50), -26], spin: 1.8, mouth: 'smile', ...k });
  switch (anim) {
    case 'idle':
      return [
        { nearArm: HANG_NEAR, farArm: HANG_FAR },
        { stretch: -2, nearArm: { ...HANG_NEAR, to: [-6, 31] }, farArm: { ...HANG_FAR, to: [9, 32] } },
      ];
    // Set a target, step into the pass, give at the elbows, then load both feet under the hips.
    // From behind, sit over the planted foot and cradle outside the hip.
    // The jersey stays clear of the ball even as the player turns.
    case 'receive':
      return [
        { dip: 5, lean: 4, near: [-16, 0, 0], far: [18, 6, -12], nearArm: { to: [v(0, 23, 12), 4], hand: 'open', aim: -55 }, farArm: { to: [v(12, 30, 26), -8], hand: 'open', aim: -70 } },
        { dip: 3, lean: 11, near: [-21, 0, 12], far: [26, 0, 0], ball: [v(19, 36, 39), 6], nearArm: { ...nearBall, hand: 'open', grip: [-20, 6] }, farArm: { ...farBall, hand: 'open', grip: [19, -3] } },
        { dip: 5, lean: 10, near: [-21, 0, 10], far: [26, 0, 0], ball: [v(18, 34, 38), 9], nearArm: nearBall, farArm: farBall },
        { dip: 12, shift: v(0, -13, -15), lean: v(2, 2, -5), near: [v(-21, -8, -6), 0, 0], far: [v(26, 39, 37), 0, 0], ball: [v(0, 13, 26), 18], nearArm: nearBall, farArm: farBall },
        { dip: 15, shift: v(0, -13, -14), lean: v(7, 3, -5), near: [v(-19, -8, -7), 0, 0], far: [v(20, 33, 34), 0, 0], ball: [v(-4, 13, 25), v(24, 24, 20)], nearArm: nearBall, farArm: farBall },
      ];
    case 'hold':
      return [
        { dip: 8, lean: 5, near: [-19, 0, 0], far: [20, 0, 0], ball: [v(4, 25, 31), v(24, 24, 20)], nearArm: nearBall, farArm: farBall },
        { dip: 10, lean: 6, near: [-19, 0, 0], far: [20, 0, 0], ball: [v(7, 28, 33), v(26, 26, 22)], nearArm: nearBall, farArm: farBall },
      ];
    case 'pass':
      return [
        { dip: 9, lean: -1, near: [-19, 0, 0], far: [17, 0, 0], ball: [v(2, 19, 29), 22], nearArm: { ...nearBall, bend: [-1, 0.6] }, farArm: { ...farBall, bend: [1, 0.6] } },
        { dip: 7, lean: 10, near: [-21, 0, 8], far: [28, 5, -14], ball: [v(20, 34, 36), v(18, 18, 14)], nearArm: nearBall, farArm: farBall },
        { dip: 9, lean: 15, near: [-22, 0, 24], far: [31, 0, 0], tilt: v(4, 5, 0), mouth: 'parted', nearArm: { to: [v(54, 48, 50), v(6, 6, 0)], hand: 'open' }, farArm: { to: [v(26, 38, 30), v(3, 2, -4)], hand: 'open', ...(back && { layer: behind }) } },
        { dip: 10, lean: 14, near: [-22, 0, 28], far: [31, 0, 0], tilt: v(3, 4, 0), nearArm: { to: [v(50, 45, 46), v(12, 12, 6)], flex: 24 }, farArm: { to: [v(25, 36, 28), v(10, 10, 2)], flex: 24 } },
        { dip: 5, lean: 7, near: [-19, 0, 6], far: [23, 0, 0], nearArm: { to: [v(12, 18, 6), 26], hand: 'fist' }, farArm: { to: [v(16, 18, 18), 25], hand: 'fist' } },
      ];
    case 'jumpShot': {
      // All three styles pass through the same last grip and let go at the same height.
      // Keep the shooting wrist up through the landing so the finish reads at match scale.
      const set: Key = { dip: -2, lean: 2, stretch: 1, near: [-13, 0, 30], far: [13, 0, 30], ball: [v(10, 16, 10), v(-63, -61, -63)], spin: 0.8, nearArm: nearHigh, farArm: farHigh };
      const release: Key = { dip: -3, lean: 3, stretch: 2, near: [-12, 0, 40], far: [12, 0, 40], nearArm: nearUp([v(12, 20, 12), v(-74, -72, -74)]), farArm: farUp([v(13, 14, 13), -58]) };
      if (form === 'snap') {
        // Tight pocket, quick peel of the guide hand, wrist folded over the front foot.
        const snap = (x: number, y: number): Hand => ({ ...nearUp([x, y], 'palm'), aim: 66 });
        return [
          { dip: 18, lean: 12, near: [-15, 0, 0], far: [14, 0, 0], ball: [v(2, 23, 28), 15], nearArm: nearBall, farArm: farBall },
          { dip: 9, lean: 8, near: [-14, 0, 2], far: [13, 0, 4], ball: [v(-22, 46, 34), v(-9, -14, -14)], nearArm: { ...nearBall, grip: [-8, 14] }, farArm: farBall },
          set,
          { ...release, nearArm: snap(17, -75), farArm: farUp([v(15, 18, 15), -35]) },
          { dip: -1, lean: 6, near: [-17, 0, 26], far: [17, 0, 22], nearArm: snap(v(22, 20, 22), -74), farArm: { to: [18, -5], hand: 'open' } },
          { dip: 9, lean: 10, near: [-16, 0, 0], far: [23, 0, 0], nearArm: snap(v(27, 23, 27), -72), farArm: { to: [20, 21] } },
        ];
      }
      if (form === 'high') {
        // Upright rise, tall extension and an open guide arm for balance on the way down.
        const tall = (y: number): Hand => ({ ...nearUp([v(-3, 14, -3), y], 'palm'), aim: -14 });
        return [
          { dip: 10, lean: 2, near: [-23, 0, 0], far: [25, 0, 0], ball: [v(14, 30, 32), 14], nearArm: nearBall, farArm: farBall },
          { dip: 1, lean: 1, near: [-19, 0, 10], far: [18, 0, 10], ball: [v(-30, 46, 36), v(-14, -27, -27)], nearArm: { ...nearBall, grip: [-11, 11] }, farArm: farBall },
          set,
          { ...release, nearArm: tall(-74), farArm: farUp([21, -57]) },
          { dip: -2, lean: 1, stretch: 2, near: [-10, 0, 33], far: [10, 0, 33], nearArm: tall(-73), farArm: farUp([34, -27]) },
          { dip: 8, lean: 1, near: [-17, 0, 0], far: [17, 0, 0], nearArm: tall(-66), farArm: { to: [37, 9], hand: 'open' } },
        ];
      }
      return [
        { dip: 15, lean: 8, near: [-18, 0, 0], far: [19, 0, 0], ball: [v(10, 27, 31), v(24, 24, 20)], nearArm: nearBall, farArm: farBall },
        { dip: 5, lean: 5, near: [-16, 0, 6], far: [17, 0, 6], ball: [v(-12, 43, 36), v(2, -8, -8)], nearArm: { ...nearBall, grip: [-11, 11] }, farArm: farBall },
        set, release,
        { dip: -2, lean: 3, stretch: 1, near: [-13, 0, 34], far: [13, 0, 34], nearArm: { ...nearUp([v(-16, 4, -16), -42], 'palm'), aim: 30 }, farArm: farUp([20, -18]) },
        { dip: 12, lean: 8, near: [-20, 0, 0], far: [21, 0, 0], nearArm: { to: [v(-25, 30, -25), -2], hand: 'fist', aim: v(135, -12, 135) }, farArm: { to: [10, 28], hand: 'fist', bend: [1, 0] } },
      ];
    }
    case 'layup':
      return [
        { dip: 11, lean: 12, near: [-24, 7, 40], far: [16, 0, 0], ball: [v(12, 26, 31), 25], nearArm: nearBall, farArm: farBall },
        { dip: 1, lean: 9, near: [14, 20, -4], far: [-7, 0, 26], ball: [v(-10, 42, 36), v(4, 0, 0)], nearArm: nearBall, farArm: farBall },
        { dip: -3, lean: 5, tilt: v(-5, -5, 0), near: [15, 25, 4], far: [-12, 2, 48], ball: [v(16, 28, 16), v(-61, -60, -61)], spin: 1, nearArm: { to: 'ball', grip: [-9, 15], bend: [-1, 0.1] }, farArm: { to: [27, v(-4, 2, -4)], hand: 'open', ...(back && { layer: behind }) }, mouth: 'parted' },
        { dip: -4, lean: 6, stretch: 2, tilt: v(-6, -6, 0), near: [13, 21, 10], far: [-14, 3, 54], nearArm: nearUp([v(22, 30, 22), v(-73, -72, -73)]), farArm: { to: [29, 4], hand: 'open', ...(back && { layer: behind }) }, mouth: 'parted' },
        { dip: -1, lean: 5, near: [2, 9, 18], far: [-10, 3, 34], nearArm: { ...nearUp([v(-14, 4, -14), -42]), aim: 15 }, farArm: { to: [26, 14], hand: 'open' } },
        { dip: 14, lean: 11, near: [-18, 0, 0], far: [21, 0, 0], nearArm: { to: [v(-25, 30, -25), -2], hand: 'fist', aim: v(135, -12, 135) }, farArm: { to: [10, 28], hand: 'fist', bend: [1, 0] } },
      ];
    case 'dunk':
      return [
        { dip: 14, lean: 14, near: [-22, 5, 36], far: [17, 0, 0], ball: [v(8, 24, 31), 26], nearArm: nearBall, farArm: farBall, mouth: 'parted' },
        { dip: 0, lean: 6, near: [15, 24, -2], far: [-8, 3, 36], ball: [v(-38, -26, -47), v(2, 4, 8)], nearArm: { to: 'ball', grip: [v(2, 2, 6), -12], bend: [v(-1, -1, 1), v(0.3, 0.3, 1)], ...(back && { layer: 'over' as const }) }, farArm: { to: [27, -14], hand: 'open', ...(back && { layer: behind }) }, mouth: 'parted' },
        { dip: -3, lean: 0, stretch: 2, tilt: v(-8, -9, 0), head: v(-6, -6, 0), near: [9, 27, 22], far: [-14, 21, 62], ball: [v(-34, -32, -34), v(-52, -54, -52)], spin: 1.3, nearArm: { to: 'ball', grip: [4, 12], bend: [-1, 0.2] }, farArm: { to: [v(26, 32, 26), -30], hand: 'open', bend: [1, 0.2], layer: behind }, mouth: 'smile' },
        { dip: -4, lean: 7, stretch: 3, near: [8, 23, 24], far: [-15, 17, 60], ball: [v(16, 22, 16), v(-70, -69, -70)], spin: 1.8, nearArm: { to: 'ball', grip: [-9, 14], bend: [-1, 0.1] }, farArm: { to: [28, -18], hand: 'open', ...(back && { layer: behind }) }, mouth: 'smile' },
        { dip: -1, lean: 15, tilt: v(9, 10, 0), head: v(5, 6, 0), near: [-3, 17, 32], far: [-19, 12, 56], nearArm: { to: [v(68, 62, 66), v(-34, -36, -38)], bend: [-0.3, -1], flex: 50 }, farArm: { to: [27, 2], hand: 'open', ...(back && { layer: behind }) }, mouth: 'smile' },
        { dip: 0, lean: 6, near: [-8, 7, 30], far: [9, 10, 30], nearArm: { to: [v(58, 52, 56), -14], bend: [0, 1], flex: 40 }, farArm: { to: [24, 10], hand: 'fist' }, mouth: 'smile' },
        { dip: 17, lean: 11, near: [-22, 0, 0], far: [23, 0, 0], nearArm: { to: [v(-15, 14, -15), 20], hand: 'fist', ...(back && { layer: 'over' as const }) }, farArm: { to: [24, 18], hand: 'fist' }, mouth: 'smile' },
      ];
    case 'rebound': {
      // Open wide, clamp both sides of the ball and bring it down beside the cheek.
      // Keep the fingers on the edges so the orange is readable between them.
      const grip = (width: number, y: number, angle: number, phase?: 'open' | 'lower'): Pick<Key, 'nearArm' | 'farArm'> => {
        const hand: HandShape = phase === 'open' ? 'open' : 'palm';
        const layer = back ? behind : 'top';
        return {
          // Lead with the elbow on the way down, before the hand crosses shoulder height.
          nearArm: { to: 'ball', grip: [-width, y], hand, aim: -angle, bend: phase === 'lower' ? [0, 1] : [-1, 0], layer },
          farArm: { to: 'ball', grip: [width, y], hand, aim: angle - 180, bend: [1, 0], layer },
        };
      };
      const planted = { near: [-26, 0, 0] as Foot, far: [27, 0, 0] as Foot };
      return [
        { dip: 16, lean: 9, near: [-21, 0, 0], far: [21, 0, 0], nearArm: { to: [-16, 18], hand: 'open', ...(back && { layer: 'over' as const }) }, farArm: { to: [20, 14], hand: 'open' } },
        { dip: -3, lean: 3, stretch: 2, near: [-10, 5, 42], far: [13, 11, 30], ball: [v(8, 14, 8), -76], ...grip(25, 18, 68, 'open'), mouth: 'parted' },
        { dip: -3, lean: 3, stretch: 2, near: [-10, 6, 46], far: [14, 13, 32], ball: [v(8, 14, 8), -69], spin: 0.9, ...grip(18, 9, 63), mouth: 'parted' },
        { dip: 0, lean: 4, head: -5, near: [-21, 4, 20], far: [23, 5, 16], ball: [v(28, 34, 38), -36], spin: 0.8, ...grip(18, 7, 55, 'lower') },
        { dip: 8, lean: 6, ...planted, ball: [v(19, 27, 32), -2], spin: 0.6, ...grip(18, 6, 44, 'lower') },
        { dip: 15, lean: 7, ...planted, ball: [v(5, 24, 29), 20], ...grip(18, 5, 32) },
      ];
    }
    case 'contest':
      return [
        { dip: 13, lean: 7, near: [-22, 0, 0], far: [23, 0, 0], nearArm: { to: [-21, 12], hand: 'open', ...(back && { layer: 'over' as const }) }, farArm: { ...farUp([24, -26]) } },
        { dip: -3, lean: 6, stretch: 2, near: [-15, 3, 38], far: [11, 7, 34], nearArm: { to: [-25, 4], hand: 'open', ...(back && { layer: 'over' as const }) }, farArm: farUp([v(20, 30, 20), -68]), mouth: 'parted' },
        { dip: -4, lean: 7, stretch: 3, near: [-14, 5, 44], far: [10, 9, 40], nearArm: nearUp([v(-4, 16, -4), -66]), farArm: farUp([v(18, 28, 18), -72]), mouth: 'parted' },
        { dip: 13, lean: 7, near: [-23, 0, 0], far: [24, 0, 0], nearArm: nearUp([-19, -20]), farArm: farUp([24, -26]) },
      ];
    case 'steal':
      if (swipe === 'tip') return [
        { dip: 13, lean: 9, near: [-22, 0, 0], far: [24, 0, 0], nearArm: { to: [-20, 20], hand: 'open' }, farArm: { to: [21, 4], hand: 'open' } },
        // Throw the outside hand across the lane, the other arm counterbalancing.
        {
          dip: 5, lean: 17, tilt: -8, head: -5, near: [-32, 8, 36], far: [30, 0, 0], nearArm: { to: [-36, 15], hand: 'open' }, mouth: 'parted',
          ...(contact && { ball: [contact.x - 17, 84 + 2 * stature - contact.up] as P }),
          farArm: contact ? { to: 'ball', grip: [-6, 4], hand: 'open', aim: -34 } : { to: [39, -17], hand: 'open', aim: -34 },
        },
      ];
      if (swipe === 'strip' || swipe === 'pick') {
        const low = swipe === 'strip';
        const reach = contact?.x ?? 17;
        const lean = reach < 0 ? -9 : reach > 50 ? 25 : 17;
        const height = contact ? 71 + 2 * stature - contact.up : 26;
        return [
          // Hack downwards and scoop, or receive a pass squarely in both hands.
          low
            ? { dip: 18, lean, tilt: 10, head: 6, near: [-31, 0, 22], far: [34, 0, 0], ball: [reach - lean, height], nearArm: { to: [-27, -3], hand: 'open' }, farArm: { to: 'ball', grip: [reach > 50 ? -4 : 7, -12], hand: 'open', aim: reach > 50 ? 54 : 136, layer: 'top' }, mouth: 'parted' }
            : { dip: 2, lean: 6, near: [-24, 6, 26], far: [27, 0, 0], ball: [24, 7], nearArm: nearBall, farArm: farBall, mouth: 'parted' },
          low
            ? { dip: 21, lean: 14, tilt: 8, head: 7, near: [-27, 4, 28], far: [34, 0, 0], ball: [2, 36], spin: 1.5, nearArm: { ...nearBall, grip: [-16, -4] }, farArm: { ...farBall, grip: [13, -8] } }
            : { dip: 12, shift: v(0, 0, -14), lean: v(4, 4, -5), near: [v(-24, -24, -10), 0, 0], far: [v(27, 27, 41), 0, 0], ball: [v(2, 2, 25), 17], nearArm: nearBall, farArm: farBall },
          { dip: 13, lean: 6, near: [-22, 0, 0], far: [24, 0, 0], ball: [v(8, 23, 27), 22], nearArm: nearBall, farArm: farBall },
          // Bring it to the centre before taking the first bounce in either hand.
          { dip: 5, lean: 7, near: [-18, 9, 28], far: [22, 0, 0], ball: [v(6, 3, 1), 29], nearArm: nearBall, farArm: farBall },
        ];
      }
      return [
        { dip: 14, lean: 8, near: [-23, 0, 0], far: [23, 0, 0], nearArm: { to: [-16, 18], hand: 'open', ...(back && { layer: 'over' as const }) }, farArm: { to: [24, 12], hand: 'open' } },
        { dip: 20, lean: 22, tilt: v(12, 13, 0), head: v(5, 6, 0), near: [-31, 0, 26], far: [35, 0, 0], nearArm: { to: [-22, 2], hand: 'open', ...(back && { layer: 'over' as const }) }, farArm: { to: [v(42, 44, 42), 20], hand: 'open', bend: [0.2, 1] }, mouth: 'parted' },
        { dip: 21, lean: 23, tilt: v(14, 15, 0), head: v(6, 7, 0), near: [-32, 0, 30], far: [36, 0, 0], nearArm: { to: [-24, -5], hand: 'open', ...(back && { layer: 'over' as const }) }, farArm: { to: [v(32, 36, 34), 36], hand: 'open', bend: [1, -0.2], flex: 14 }, mouth: 'parted' },
        { dip: 10, lean: 10, near: [-22, 0, 6], far: [24, 0, 0], nearArm: { to: [-14, 20], hand: 'fist', ...(back && { layer: 'over' as const }) }, farArm: { to: [20, 18], hand: 'fist' } },
      ];
    case 'celebrate':
      return [
        { dip: 5, lean: 3, near: [-17, 0, 0], far: [18, 0, 0], nearArm: nearUp([-20, -34], 'fist'), farArm: farUp([22, -34], 'fist'), mouth: 'smile' },
        { dip: -3, lean: 3, stretch: 2, near: [-15, 6, 34], far: [16, 8, 30], nearArm: nearUp([-22, -58], 'fist'), farArm: farUp([25, -58], 'fist'), mouth: 'smile' },
        { dip: 3, lean: 4, near: [-19, 0, 0], far: [20, 0, 0], nearArm: { to: [-15, 22], hand: 'fist', ...(back && { layer: 'over' as const }) }, farArm: farUp([25, -46], 'fist'), mouth: 'smile' },
        { dip: 11, lean: 8, tilt: v(5, 5, 0), near: [-21, 0, 0], far: [22, 0, 0], nearArm: { to: [-19, 16], hand: 'fist', ...(back && { layer: 'over' as const }) }, farArm: { to: [27, 6], hand: 'fist', bend: [0.6, 1] }, mouth: 'smile' },
      ];
    // ── The show ──
    // Up with it in one hand: rising, cocked behind the ear, spread like a star, and slammed from above the ring.
    case 'dunkOne':
      return [
        { dip: -2, lean: 5, near: [13, 24, 0], far: [-10, 8, 48], ball: [v(-34, -28, -40), v(14, 14, 12)], nearArm: { to: 'ball', grip: [v(2, 2, 6), -12], bend: [-1, 0.3], ...(back && { layer: 'over' as const }) }, farArm: { to: [27, -12], hand: 'open', ...(back && { layer: behind }) }, mouth: 'parted' },
        { dip: -4, lean: -4, stretch: 3, tilt: v(-9, -10, 0), head: v(-6, -6, 0), near: [16, 30, 14], far: [-18, 24, 70], ball: [v(-40, -38, -40), v(-50, -52, -50)], spin: 1.3, nearArm: { to: 'ball', grip: [5, 12], bend: [-1, 0.2] }, farArm: { to: [v(32, 38, 32), -26], hand: 'open', bend: [1, 0.2], layer: behind }, mouth: 'smile' },
        { dip: -4, lean: 1, stretch: 3, near: [-37, 24, 40], far: [37, 26, -24], ball: [v(-26, -22, -26), -71], spin: 1.1, nearArm: { to: 'ball', grip: [4, 13], bend: [-1, 0.1] }, farArm: { to: [42, -22], hand: 'open', bend: [1, 0.1], ...(back && { layer: behind }) }, mouth: 'smile' },
        slam({ near: [-8, 22, 48], far: [-20, 16, 66], nearArm: { to: 'ball', grip: [-11, -9], bend: [-0.3, -1], aim: 48, ...(back && { layer: behind }) }, farArm: { to: [16, 24], hand: 'fist', ...(back && { layer: behind }) } }),
      ];
    // Two hands: rising, balled up (for a spin or a flip), cocked right behind the head, slammed.
    case 'dunkTwo':
      return [
        { dip: -2, lean: 4, near: [13, 24, 0], far: [-10, 8, 48], ball: [v(20, 30, 32), v(14, 12, 10)], nearArm: nearBall, farArm: farBall, mouth: 'parted' },
        { dip: 4, lean: 10, near: [6, 38, 14], far: [-8, 36, 30], ball: [v(16, 26, 32), v(24, 22, 20)], nearArm: nearBall, farArm: farBall, mouth: 'smile' },
        { dip: -4, lean: -9, stretch: 3, tilt: v(-5, -6, 0), head: v(-5, -5, 0), near: [-6, 28, 66], far: [-20, 26, 76], ball: [v(-12, -22, -12), v(-68, -67, -68)], spin: 1.2, nearArm: { ...nearHigh, grip: [-13, 10] }, farArm: { ...farHigh, grip: [14, 9] }, mouth: 'parted' },
        slam({ near: [4, 26, 30], far: [-10, 22, 52], nearArm: { to: 'ball', grip: [-13, -6], bend: [-0.3, -1], aim: 40, ...(back && { layer: behind }) }, farArm: { to: 'ball', grip: [2, -13], bend: [1, 0], aim: 60, layer: behind } }),
      ];
    // A whole circle of the arm: down in front, past the hip, up behind and over.
    case 'dunkMill': {
      const wheel = (x: number, y: number, grip: P, bend: P, over: boolean): Key => ({
        dip: -4, lean: 2, stretch: 2, tilt: v(-5, -6, 0), near: [14, 28, 10], far: [-17, 20, 64], ball: [x, y],
        nearArm: { to: 'ball', grip, bend, ...(back && { layer: over ? ('over' as const) : behind }) }, farArm: { to: [v(32, 38, 32), -20], hand: 'open', bend: [1, 0.2], layer: behind }, mouth: 'smile',
      });
      return [
        { ...wheel(v(26, 34, -30), v(20, 20, 26), [-12, -4], [-0.4, 1], true), dip: -2, mouth: 'parted' },
        wheel(v(4, 16, -30), 44, [-7, -11], [-1, 0.3], true),
        wheel(-28, 52, [2, -13], [-1, 0.2], true),
        wheel(-56, 36, [10, -9], [-1, -0.2], true),
        wheel(-64, 2, [13, 1], [-0.4, -1], true),
        wheel(-52, -36, [9, 10], [-1, -0.4], false),
        wheel(v(-24, -20, -24), -68, [3, 13], [-1, 0.1], false),
        slam({ near: [-8, 22, 48], far: [-20, 16, 66], nearArm: { to: 'ball', grip: [-11, -9], bend: [-0.3, -1], aim: 48, ...(back && { layer: behind }) }, farArm: { to: [16, 24], hand: 'fist', ...(back && { layer: behind }) } }),
      ];
    }
    // From one hand, under a raised knee, to the other.
    case 'dunkLegs': {
      const over = back ? { layer: 'over' as const } : { layer: 'top' as const };
      return [
        { dip: -2, lean: 5, near: [15, 26, -4], far: [-12, 10, 50], ball: [v(-32, -24, -36), 26], nearArm: { to: 'ball', grip: [4, -12], bend: [-1, 0.3], ...over }, farArm: { to: [28, 0], hand: 'open', ...(back && { layer: behind }) }, mouth: 'parted' },
        { dip: -2, lean: 12, near: [26, 42, -10], far: [-18, 12, 58], ball: [v(-22, -14, -26), 54], nearArm: { to: 'ball', grip: [2, -13], bend: [-1, 0.3], ...over }, farArm: { to: [26, 22], hand: 'open', ...(back && { layer: behind }) }, mouth: 'parted' },
        { dip: -2, lean: 16, near: [30, 44, -10], far: [-18, 12, 60], ball: [v(8, 12, 8), 62], nearArm: { to: 'ball', grip: [-12, -8], bend: [-1, 0.3], ...over }, farArm: { to: 'ball', grip: [12, -8], bend: [1, 0.3], ...over }, mouth: 'parted' },
        { dip: -2, lean: 10, near: [22, 40, -4], far: [-18, 14, 60], ball: [46, 44], nearArm: { to: [-22, 14], hand: 'open', ...(back && { layer: 'over' as const }) }, farArm: { to: 'ball', grip: [-3, -13], bend: [1, 0.2], ...over }, mouth: 'smile' },
        { dip: -4, lean: 4, stretch: 2, near: [14, 32, 4], far: [-18, 18, 62], ball: [v(60, 60, 60), 4], nearArm: { to: [-26, 4], hand: 'open', ...(back && { layer: 'over' as const }) }, farArm: { to: 'ball', grip: [-13, 2], bend: [0.4, 1], ...over }, mouth: 'smile' },
        { dip: -4, lean: 0, stretch: 3, near: [6, 26, 20], far: [-18, 20, 64], ball: [v(30, 30, 30), -70], nearArm: { to: [-28, -8], hand: 'open', ...(back && { layer: 'over' as const }) }, farArm: { to: 'ball', grip: [2, 13], bend: [1, 0.1], ...over }, mouth: 'smile' },
        slam({ near: [-6, 22, 44], far: [-20, 18, 64], nearArm: { to: [-24, 12], hand: 'fist', ...(back && { layer: 'over' as const }) }, farArm: { to: 'ball', grip: [-6, -13], bend: [1, 0], aim: 55, ...(back ? { layer: behind } : { layer: 'top' as const }) } }),
      ];
    }
    // Turned away from the ring: swung up from the knees and thrown down behind him.
    case 'dunkBack':
      return [
        { dip: -2, lean: 4, near: [13, 24, 0], far: [-10, 8, 48], ball: [v(20, 30, 32), 16], nearArm: nearBall, farArm: farBall, mouth: 'parted' },
        { dip: 2, lean: 14, near: [10, 32, 6], far: [-14, 26, 50], ball: [v(18, 26, 34), 42], nearArm: { ...nearBall, grip: [-15, -6] }, farArm: { ...farBall, grip: [15, -8] }, mouth: 'smile' },
        { dip: -4, lean: -2, stretch: 3, near: [8, 24, 24], far: [-14, 18, 58], ball: [2, -73], nearArm: nearHigh, farArm: farHigh, mouth: 'smile' },
        { dip: -2, lean: -14, stretch: 2, tilt: v(-8, -9, 0), head: v(-8, -8, 0), near: [16, 24, -8], far: [4, 18, 18], ball: [v(-50, -52, -50), -32], nearArm: { to: 'ball', grip: [11, -9], bend: [0.3, -1], aim: 132, ...(back && { layer: behind }) }, farArm: { to: [28, -14], hand: 'open', bend: [1, 0.2], ...(back && { layer: behind }) }, mouth: 'smile' },
      ];
    // The ball gone and the ring in his hands: legs kicked out in front, then behind, then let go.
    case 'dunkHang': {
      // Both wrists stay planted. Spread the elbows outside his temples.
      const near = { ...nearUp([v(16, 20, 16), -62], 'palm'), half: v(42, 47, 42), aim: -70, ...(back && { layer: behind }) };
      const far = { ...farUp([v(4, 8, 4), -62], 'palm'), half: 39, aim: -100 };
      return [
        slam({ near: [4, 26, 30], far: [-10, 22, 52], nearArm: { to: [v(58, 62, 58), -44], bend: [-0.3, -1], flex: 50 }, farArm: { to: [26, 4], hand: 'fist', ...(back && { layer: behind }) } }),
        { dip: -2, lean: -7, stretch: 4, tilt: v(-4, -5, 0), near: [34, 34, -34], far: [28, 22, -22], nearArm: near, farArm: far, mouth: 'smile' },
        { dip: -3, lean: 9, stretch: 4, tilt: v(4, 5, 0), near: [-24, 26, 74], far: [-16, 16, 60], nearArm: near, farArm: far, mouth: 'smile' },
        { dip: -2, lean: 3, near: [-10, 8, 34], far: [10, 11, 30], nearArm: nearUp([-22, -40]), farArm: farUp([24, -40]), mouth: 'smile' },
        { dip: 20, lean: 12, near: [-24, 0, 0], far: [25, 0, 0], nearArm: { to: [v(-18, 12, -18), 22], hand: 'fist', ...(back && { layer: 'over' as const }) }, farArm: { to: [26, 20], hand: 'fist' }, mouth: 'smile' },
        { dip: 2, lean: 4, near: [-19, 0, 0], far: [20, 0, 0], nearArm: { to: [-15, 26], hand: 'fist', ...(back && { layer: 'over' as const }) }, farArm: { to: [20, 26], hand: 'fist' }, mouth: 'smile' },
      ];
    }
    // Going up to meet a lob, and taking it out of the air over his head.
    case 'lob':
      return [
        { dip: 2, lean: 5, near: [12, 18, 6], far: [-10, 6, 44], nearArm: nearUp([-14, -34]), farArm: farUp([20, -38]), mouth: 'parted' },
        { dip: -4, lean: 2, stretch: 3, near: [10, 26, 16], far: [-14, 16, 60], ball: [v(6, 12, 6), -76], nearArm: nearUp([v(9, 12, 9), -70]), farArm: farUp([v(5, 10, 5), -70]), mouth: 'parted' },
        { dip: -4, lean: 2, stretch: 3, near: [12, 28, 14], far: [-15, 18, 62], ball: [v(6, 12, 6), -74], nearArm: nearHigh, farArm: farHigh, mouth: 'parted' },
        { dip: -4, lean: -3, stretch: 3, near: [15, 30, 10], far: [-17, 22, 66], ball: [v(-4, -4, -4), -74], nearArm: nearHigh, farArm: farHigh, mouth: 'smile' },
      ];
    // Under it all, with his arms over his head.
    case 'cower':
      return [-2, 2].map((shift): Key => ({
        dip: 24, shift, lean: 9, nod: 5, near: [-24, 0, 0], far: [24, 0, 0], mouth: 'parted',
        nearArm: { to: [v(6, 8, 6), -46], hand: 'open', bend: [-1, -0.2], aim: -30, layer: 'top' }, farArm: { to: [v(-2, 6, -2), -48], hand: 'open', bend: [1, -0.2], aim: -150, layer: 'top' },
      }));
    // Knocked off his feet, sat there wondering what happened, and getting up again.
    case 'floored':
      return [
        { dip: 14, lean: -20, near: [30, 26, -40], far: [36, 12, -30], tilt: v(-8, -8, 0), nearArm: { to: [-34, -8], hand: 'open', bend: [-0.4, 1], ...(back && { layer: 'over' as const }) }, farArm: farUp([30, -26]), mouth: 'parted' },
        { sat: 15, lean: -11, near: [30, 1, -55], far: [40, 3, -60], head: v(6, 6, 0), nearArm: { to: [-24, 32], hand: 'palm', ...(back && { layer: 'over' as const }) }, farArm: { to: [14, 34], hand: 'palm' }, mouth: 'parted' },
        { sat: 15, lean: -9, near: [30, 1, -55], far: [40, 3, -60], head: v(-6, -6, 0), nearArm: { to: [-24, 32], hand: 'palm', ...(back && { layer: 'over' as const }) }, farArm: { ...farUp([v(12, 14, 12), -26]) }, mouth: 'parted' },
        { dip: 24, lean: 18, near: [-24, 0, 14], far: [26, 0, 0], nearArm: { to: [-10, 36], hand: 'palm', ...(back && { layer: 'over' as const }) }, farArm: { to: [18, 32], hand: 'palm' }, mouth: 'parted' },
      ];
    case 'nod': {
      // Eyes up, chin down, then the first lean into the run back.
      const stance = { near: [-19, 0, 0] as Foot, far: [20, 0, 0] as Foot, mouth: 'smile' as const };
      return [
        { ...stance, dip: 3, lean: 2, head: v(-5, -5, 0), nearArm: { to: [-15, 24], hand: 'fist', ...(back && { layer: 'over' as const }) }, farArm: { to: [24, 23], hand: 'fist' } },
        { ...stance, dip: 8, lean: 8, head: v(13, 14, 0), tilt: v(4, 5, 0), nearArm: { to: [-14, 21], hand: 'fist', ...(back && { layer: 'over' as const }) }, farArm: { to: [27, 16], hand: 'fist' } },
        { ...stance, dip: 3, lean: 5, head: v(-3, -3, 0), tilt: v(3, 3, 0), nearArm: { to: [-18, 20], hand: 'fist', ...(back && { layer: 'over' as const }) }, farArm: { to: [29, 14], hand: 'fist' } },
      ];
    }
    // Two frames each of flexing, thumping his chest, pointing, and a hand to his ear for the crowd.
    case 'swagger': {
      const stance = { near: [-22, 0, 0] as Foot, far: [23, 0, 0] as Foot, mouth: 'smile' as const };
      const hip: Hand = { to: [-13, 25], hand: 'fist', bend: [-1, 0.2], ...(back && { layer: 'over' as const }) };
      return [
        { ...stance, dip: 6, lean: 2, nearArm: { to: [-19, -24], hand: 'fist', bend: [-1, 0.9], half: 21 }, farArm: { to: [21, -24], hand: 'fist', bend: [1, 0.9], half: 21, layer: behind } },
        { ...stance, dip: 10, lean: 5, tilt: v(4, 4, 0), nearArm: { to: [-15, -21], hand: 'fist', bend: [-1, 0.7], half: 22 }, farArm: { to: [17, -21], hand: 'fist', bend: [1, 0.7], half: 22, layer: behind } },
        { ...stance, dip: 7, lean: 1, head: v(-4, -4, 0), nearArm: { to: [v(16, 14, 8), 14], hand: 'fist', bend: [-1, 0.6] }, farArm: { to: [30, 10], hand: 'open' } },
        { ...stance, dip: 9, lean: 4, nearArm: { to: [v(2, 4, 0), 8], hand: 'fist', bend: [-1, 0.4] }, farArm: { to: [30, 6], hand: 'open' } },
        { ...stance, dip: 5, lean: 7, nearArm: hip, farArm: { to: [46, -16], hand: 'fist', bend: [0.1, 1], ...(back && { layer: behind }) } },
        { ...stance, dip: 8, lean: 9, tilt: v(4, 4, 0), nearArm: hip, farArm: { to: [48, -10], hand: 'fist', bend: [0.1, 1], ...(back && { layer: behind }) } },
        { ...stance, dip: 8, lean: 9, head: v(8, 8, 0), nearArm: hip, farArm: { ...farUp([v(18, 20, 18), -28]), bend: [1, 0.4] } },
        { ...stance, dip: 11, lean: 12, head: v(12, 12, 0), nearArm: hip, farArm: { ...farUp([v(17, 19, 17), -30]), bend: [1, 0.4] } },
      ];
    }
    // Bent over with his hands on his knees, getting his breath.
    case 'spent':
      return [0, 1].map((u): Key => ({
        dip: 13 + 2 * u, lean: 19, stretch: -7 - 2 * u, nod: 5 + u, near: [-22, 0, 0], far: [23, 0, 0], mouth: 'parted',
        nearArm: { to: [v(-13, 0, -13), 32 - u], half: 17.5, bend: [-1, 0], ...(back && { layer: 'over' as const }) }, farArm: { to: [v(4, 4, 8), 33 - u], half: 17.5, bend: [1, 0], ...(back && { layer: behind }) },
      }));
    // Beside the key. Keep the elbows by the ribs, then bring the hands
    // forward for a rebound. In profile both forearms point at the ring.
    case 'lane': {
      const side = view === 'side';
      type Target = [x: number, y: number, half: number, aim: number];
      const ready = (hand: HandShape, near: Target, far: Target) => {
        const arm = ([x, y, half, aim]: Target): Hand => ({ to: [x, y], half, aim, hand });
        const farArm = arm(far);
        if (side) {
          farArm.layer = behind;
          farArm.bend = [-1, 1];
        }
        return { nearArm: arm(near), farArm };
      };
      const wait = (u: number): Key => ({
        dip: 11 + u, shift: 2 * u - 1, lean: 11, near: [-25, 0, 0], far: [27, 0, 0],
        ...(side ? ready('guard', [5, 27 - u, 17, 55], [18, 22 - u, 17, 40])
          : ready('guard', [-6, 28 - u, 16, 80], [6, 27 - u, 16, 96])),
      });
      return [
        wait(0), wait(1),
        {
          dip: 19, lean: 13, near: [-31, 0, 0], far: [33, 0, 0],
          ...(side ? ready('palm', [6, 22, 17, 15], [17, 11, 17, -14])
            : ready('palm', [-9, 21, 14, 45], [10, 20, 14, 130])),
        },
        {
          dip: 5, lean: 9, near: [-25, 0, 22], far: [27, 3, 18], mouth: 'parted',
          ...(side ? ready('palm', [7, 14, 16, -19], [30, -3, 18, -38])
            : ready('open', [-14, 7, 15, -75], [15, 3, 15, -102])),
        },
      ];
    }
    // Hips stay on the cushion. Carry some height in the torso, even when slumped.
    case 'seat': {
      const sat = (u: number, slump: boolean): Key => ({
        sat: 33, near: [-14, 0, 0], far: [16, 0, 0], lean: slump ? 13 : 4, stretch: stature + (slump ? -10 : -2) - u, nod: slump ? 6 : 0,
        nearArm: { to: [v(-7, 14, -11), slump ? 24 : 27], half: 17, bend: [-1, 0.2], ...(back && { layer: 'over' as const }) }, farArm: { to: [v(10, 18, 11), slump ? 24 : 27], half: 17, bend: [1, 0.2], ...(back && { layer: behind }) },
      });
      return [sat(0, false), sat(1, false), sat(0, true), sat(1.5, true)];
    }
    default:
      return [{ nearArm: HANG_NEAR, farArm: HANG_FAR }];
  }
}

/**
 * Six beats: read, load, push off, reach,
 * follow through and take the weight. The far hand always leads, even mirrored.
 * In profile the shoulders are closer together, so open the elbows round the head.
 */
function contestKey(challenge: Challenge, view: View, stature: number, frame: number): Key {
  const side = view === 'side';
  const reach = stature * 0.5;
  const lead = (x: number, y: number, aim: number): Hand => ({
    to: [x + (side ? 13 : 0), y], hand: 'open', aim, bend: [1, 0.4], layer: 'behind',
  });
  const off = (x: number, y: number, aim: number): Hand => ({
    to: [x - (side ? 9 : 0), y], hand: 'open', aim, bend: [0, 1], layer: 'over',
  });
  if (challenge === 'chase') {
    // One-foot take-off. Drive the knee and throw the other arm back for balance.
    switch (frame) {
      case 0: return { dip: 5, lean: 16, head: -6, near: [-28, 15, 51], far: [27, 1, -8],
        nearArm: { to: [38, 4], hand: 'fist', bend: [-1, 1], layer: view === 'back' ? 'behind' : 'over' },
        farArm: { to: [-16, 29], hand: 'fist', layer: 'behind' } };
      case 1: return { dip: 17, lean: 20, stretch: -3, head: -10, near: [-19, 0, 0], far: [13, 6, 21],
        nearArm: off(-28, 22, 145), farArm: lead(25, -13, -57) };
      case 2: return { dip: 1, lean: 14, tilt: -8, head: -13, near: [-24, 4, 36], far: [17, 22, 4],
        nearArm: off(-34, 12, 162), farArm: lead(28, -44, -68), mouth: 'parted' };
      case 3: return { dip: -4, lean: 17, stretch: 3, tilt: -12, head: -10, near: [-36, 24, 64], far: [19, 26, 15],
        nearArm: off(-40, 6, 168), farArm: lead(38, -62 - reach, -50), mouth: 'parted' };
      case 4: return { dip: -1, lean: 16, tilt: -4, head: -4, near: [-33, 22, 56], far: [22, 12, 4],
        nearArm: off(-32, 19, 141), farArm: lead(43, -34, 5), mouth: 'parted' };
      default: return { dip: 19, lean: 18, stretch: -5, nod: 3, near: [-30, 5, 30], far: [26, 0, 0],
        nearArm: off(-21, 24, 110), farArm: lead(33, 11, 34) };
    }
  }
  if (challenge === 'rim') {
    // Square both feet, spring straight up and keep both palms high on the way down.
    switch (frame) {
      case 0: return { dip: 9, lean: 5, head: -4, near: [-26, 6, 10], far: [24, 0, 0],
        nearArm: off(-27, -5, -142), farArm: lead(28, -12, -51) };
      case 1: return { dip: 20, lean: 8, stretch: -4, head: -8, near: [-26, 0, 0], far: [24, 0, 0],
        nearArm: off(-24, -18, -98), farArm: lead(24, -22, -78) };
      case 2: return { dip: 1, lean: 3, head: -10, near: [-21, 4, 24], far: [20, 4, 24],
        nearArm: off(-20, -46, -97), farArm: lead(22, -49, -79), mouth: 'parted' };
      case 3: return { dip: -4, lean: 1, stretch: 4, head: -9, near: [-14, 7, 39], far: [14, 7, 39],
        nearArm: off(-15, -69 - reach, -94), farArm: lead(17, -72 - reach, -83), mouth: 'parted' };
      case 4: return { dip: -1, lean: 2, stretch: 2, head: -6, near: [-18, 4, 24], far: [19, 4, 24],
        nearArm: off(-23, -47, -110), farArm: lead(24, -58, -77), mouth: 'parted' };
      default: return { dip: 18, lean: 7, stretch: -3, nod: 2, near: [-27, 0, 0], far: [27, 0, 0],
        nearArm: off(-32, -3, -157), farArm: lead(30, -11, -42) };
    }
  }
  // Brake on a wide leading foot. Stay back from the shooter and keep a hand in the passing lane.
  switch (frame) {
    case 0: return { dip: 7, lean: 10, head: -3, near: [-22, 0, 0], far: [19, 8, -10],
      nearArm: off(-15, 22, 116), farArm: lead(27, -19, -63) };
    case 1: return { dip: 16, lean: 2, stretch: -3, head: -5, near: [-22, 0, 0], far: [32, 0, 0],
      nearArm: off(-26, 13, 159), farArm: lead(25, -31, -72) };
    case 2: return { dip: 6, lean: -3, tilt: -5, head: -8, near: [-22, 4, 15], far: [28, 2, 8],
      nearArm: off(-32, 6, 168), farArm: lead(24, -48, -74) };
    case 3: return { dip: 0, lean: -5, tilt: -8, head: -9, near: [-20, 6, 23], far: [24, 4, 15],
      nearArm: off(-34, 9, 164), farArm: lead(23, -64 - reach, -77) };
    case 4: return { dip: 4, lean: -3, tilt: -4, head: -6, near: [-22, 4, 13], far: [26, 2, 8],
      nearArm: off(-30, 11, 146), farArm: lead(26, -47, -72) };
    default: return { dip: 15, lean: 4, stretch: -2, near: [-25, 0, 0], far: [29, 0, 0],
      nearArm: off(-28, 9, 155), farArm: lead(28, -17, -55) };
  }
}

/** Short, alternating steps into the pick. A planted player breathes without moving either sole.
 * The roll opens the shoulders and offers a hand, the two switching defenders point to their new men. */
function screenPose(a: ChibiLook, view: View, anim: ScreenAnim, frame: number, moving: boolean): Pose {
  const u = frame * 2 * Math.PI / FRAMES[anim];
  const swing = Math.sin(u);
  const step = moving ? swing : 0;
  const reach = moving ? Math.cos(u) : 0;
  const side = view === 'side';
  const back = view === 'back';
  const running = anim === 'roll' || anim === 'trail';
  // A screener shortens his last steps without crossing his feet. Only a real
  // stop locks the shoes. Use the visible build, never a rating or a jersey.
  if (anim === 'brace') {
    const heavy = a.build === 'stocky';
    const width = (heavy ? 40 : 36) - (moving ? 6 - 6 * reach : 0);
    const sink = (heavy ? 24 : 18) + (moving ? 2 * Math.cos(2 * u) - 2 : swing);
    return solve(a, view, {
      dip: sink, lean: heavy ? -6 : 1, head: heavy ? 7 : -4, stretch: -3,
      near: [-width, 8 * Math.max(0, step), 18 * Math.max(0, step)],
      far: [width, 8 * Math.max(0, -step), 18 * Math.max(0, -step)],
      // Stack the forearms across the ribs instead of reaching into the defender.
      nearArm: { to: [side ? 27 : 24, 16], half: 17, hand: 'fist', aim: -14 },
      farArm: { to: [side ? 9 : -21, 5], half: 16, hand: 'fist', aim: side ? -20 : 170 },
    });
  }
  const base = running ? 16 : 28;
  const spread = moving ? base * 0.72 + (running ? 22 : 11) * reach : base;
  const lift = running ? 17 : 9;
  const feet: Pick<Key, 'near' | 'far'> = {
    near: [-spread, lift * Math.max(0, step), Math.max(0, step) * 30],
    far: [spread, lift * Math.max(0, -step), Math.max(0, -step) * 24],
  };
  const bob = moving ? 3 * Math.cos(2 * u) : 2 * swing;
  // These hands always stay outside the shoulders. Bend below the
  // reach throughout the swing, even as the hand dips past the elbow.
  const open = (x: number, y: number, near: boolean): Hand => ({
    to: [x, y], hand: 'open', bend: [0, 1], ...(back && near && { layer: 'over' }),
  });
  switch (anim) {
    case 'protect':
      return chestGrip(solve(a, view, {
        ...feet, dip: 15 + bob, lean: 12, tilt: -7, ball: [side ? 25 : back ? 34 : 16, 29],
        nearArm: { to: 'ball', grip: [-16, 4], aim: -12 },
        farArm: { to: 'ball', grip: [14, -4], aim: 165 },
      }));
    case 'roll':
      return solve(a, view, {
        ...feet, dip: 8 + bob, lean: 13, tilt: 9, head: -7,
        nearArm: open(-24, -26 + 5 * swing, true), farArm: open(29, 13 - 8 * swing, false),
      });
    case 'trail':
      return solve(a, view, {
        ...feet, dip: 10 + bob, lean: 18, tilt: -6, head: 6,
        // The low fist opens into the balancing palm of a closeout.
        nearArm: { to: [-14 - 5 * swing, 24], bend: [0, 1], hand: 'fist' }, farArm: open(40, -8 + 6 * swing, false),
      });
    case 'drop':
      return solve(a, view, {
        ...feet, dip: 19 + bob, lean: -4, head: 6,
        nearArm: open(-27, 14 + 8 * swing, true), farArm: open(32, 17 - 6 * swing, false),
      });
    case 'switch':
      return solve(a, view, {
        ...feet, dip: 9 + bob, lean: 8, tilt: -5, mouth: 'parted',
        nearArm: open(-17, -32 + 6 * swing, true), farArm: open(42, -3 - 5 * swing, false),
      });
    case 'hedge':
      return solve(a, view, {
        ...feet, dip: 12 + bob, lean: 12, head: -5,
        nearArm: open(-27, -33 + 5 * swing, true), farArm: open(29, -35 - 5 * swing, false),
      });
  }
}

/** The lead foot opens the stance, the other catches up. During each half the
 * supporting ankle moves exactly opposite the floor travel, even into depth. */
function shuffle(a: ChibiLook, view: View, frame: number, slide: Slide): Pose {
  const { dx, dy, tired } = slide;
  const moving = !!(dx || dy);
  const phase = frame / FRAMES.defend;
  const wave = Math.sin(phase * 2 * Math.PI);
  const lead = dx ? Math.sign(dx) : dy > 0 ? -1 : 1;
  const glide = a.motion?.stride === 'glide';
  const drive = a.motion?.stride === 'drive';
  const lift = tired ? 3 : drive ? 9 : glide ? 4 : 6;
  const foot = (side: number): Foot => {
    const offset = side * lead * (0.25 - Math.abs(phase - 0.5));
    const swing = moving ? Math.max(0, wave * side * lead) : 0;
    return [side * 27 + dx * offset, lift * swing - dy * offset, swing * lift];
  };
  // Ease the high hand down towards the middle on a slide into depth.
  // Pulse with the load on both feet so reversing the step doesn't
  // reverse the arms. Glide still spreads both hands across the lanes.
  const lateral = moving ? dx / Math.hypot(dx, 2 * dy) : 0;
  const pulse = moving ? 1 - 2 * wave * wave : wave;
  const hand = (side: number): Hand => {
    const high = side * lateral;
    const reach = tired ? 21 : glide ? 36 : drive ? 25.5 - 2.5 * high : 31;
    const height = tired ? 20 : glide ? 1 : 2 - (drive ? 8 : 6) * high;
    const work = pulse * side * (tired ? 2 : 4);
    return {
      to: [side * reach, height - work], bend: [side * 0.4, 1], hand: 'open',
      ...(side < 0 && view === 'back' && { layer: 'over' as const }),
    };
  };
  // Low legs absorb the landing for an extra beat without retiming either shoe.
  const load = moving ? (tired ? [5, 5, 2, 1][frame % 4]! : (1 - Math.abs(wave)) * (drive ? 5 : glide ? 1 : 3)) : wave;
  // Leave enough shin visible on the shortest build at the bottom of a drive.
  const dip = (drive ? 16 : glide ? 10 : 13) + load + Math.min(0, a.stature);
  return solve(a, view, {
    square: true, dip,
    lean: (view === 'side' ? 11 : 4) + (tired ? 7 : drive ? 4 : glide ? -3 : 0),
    stretch: tired ? -6 : 0, nod: tired ? 4 : 0, ...(tired && { mouth: 'parted' as const }),
    near: foot(-1), far: foot(1), nearArm: hand(-1), farArm: hand(1),
  });
}

/** Back into the space between the crasher and the hoop, elbows out and hands open.
 * The counter-shift keeps both shoes on their marks as the hips sit back. */
function seal(a: ChibiLook, view: View, phase: NonNullable<HooperPicture['seal']>, frame: number, moving: boolean): Pose {
  const side = view === 'side';
  const brace = phase === 'brace';
  const turn = phase === 'turn';
  const power = a.motion?.action === 'power';
  const spring = a.motion?.action === 'spring';
  const shift = brace ? -6 : -2;
  const step = moving ? Math.sin(frame * 2 * Math.PI / FRAMES.defend) : 0;
  const near = Math.max(0, step);
  const far = Math.max(0, -step);
  const width = power ? 37 : 34;
  const reach = side ? 30 : 34;
  return solve(a, view, {
    shift, dip: brace ? (power ? 25 : 21) : turn ? (spring ? 10 : 14) : 16,
    lean: brace ? (side ? 18 : 13) : 8, tilt: turn ? -8 : -2, head: turn ? -12 : -6,
    near: [-width - shift + 6 * near, 5 * near, 0],
    far: [width - shift - 6 * far, 5 * far, 0],
    nearArm: {
      to: turn ? [side ? -24 : -18, -12] : brace ? [-reach, 9] : [-25, 18],
      hand: 'open', bend: [-1, 1], aim: turn ? -75 : -145, layer: view === 'back' ? 'over' : 'top',
    },
    farArm: {
      to: turn ? [side ? 34 : 26, spring ? -30 : -22] : brace ? [reach, 3] : [25, 14],
      hand: 'open', bend: [1, 1], aim: turn ? -65 : -45, layer: side ? 'behind' : 'over',
    },
  });
}

/** Low, wide and square, hands working; sliding, the feet reach and close without crossing. */
function defend(a: ChibiLook, view: View, frame: number, moving: boolean): Pose {
  const u = (frame / FRAMES.defend) * 2 * Math.PI;
  const back = view === 'back';
  const over = back ? { layer: 'over' as const } : {};
  const wave = Math.sin(u);
  const step = moving ? Math.max(0, Math.sin(u)) : 0;
  const close = moving ? Math.max(0, -Math.sin(u)) : 0;
  const spread = moving ? 1 - 0.38 * (1 - Math.cos(u)) * 0.5 : 1;
  return solve(a, view, {
    dip: 14 + (moving ? 2 * Math.cos(2 * u) : wave), shift: moving ? 0 : 2 * wave, lean: view === 'side' ? 13 : 7,
    near: [-28 * spread, 6 * close, 0], far: [29 * spread, 6 * step, 0],
    nearArm: { to: [-24 + 3 * wave, 2 - 11 * wave], hand: 'open', bend: [-0.4, 1], ...over },
    farArm: { to: [view === 'side' ? 36 : 28, 1 + 11 * wave], hand: 'open', bend: [0.4, 1] },
  });
}

/** Counter the opposite leg. Swing from the shoulder and let the forearm follow
 * a little later. Lengths are the arm painters' 21 and 18 texels in profile.
 * Looking up court, the forward hand recedes beside the shirt. */
function runningArm(shoulder: P, view: View, beat: number, near: boolean, build: ChibiLook['build']): Arm {
  const phase = beat * Math.PI / 6 + (near ? Math.PI : 0);
  const swing = Math.cos(phase + 0.3);
  const arc = build === 'stocky' ? 32 : build === 'lean' ? 40 : 37;
  const lower = (-4 - 31 * Math.cos(phase)) * Math.PI / 180;
  if (view === 'front') {
    // Keep the trailing wrist clear of the shirt as the shoulder turns away.
    const drive = arc * swing / 5;
    const elbow = sum(shoulder, (near ? -5 : 5) + drive, 19 - 2 * Math.abs(swing));
    const wrist = sum(elbow, near ? 13 + swing : 10, 13 * Math.sin(lower) - 1);
    return { shoulder, elbow, wrist, hand: 'fist', aim: along(elbow, wrist) - (near ? 7 : 16), layer: near ? 'over' : 'behind' };
  }
  const upper = (-18 + arc * swing) * Math.PI / 180;
  const across = view === 'side' ? 1 : 0.38;
  const outside = near ? -1 : 1;
  const rear = view === 'back';
  const elbow = sum(shoulder, 21 * Math.sin(upper) * across + (rear ? 8 * outside : 0), 21 * Math.cos(upper));
  const wrist = sum(elbow, 18 * Math.cos(lower) * (rear ? 0.5 : across), 18 * Math.sin(lower));
  return { shoulder, elbow, wrist, hand: 'fist', aim: along(elbow, wrist), layer: near && !rear ? 'over' : 'behind' };
}

/** Use the shared stride for the boots and spine. Both arms are free. */
function run(a: ChibiLook, view: View, beat: number): Pose {
  const q = carryStride(a, view, beat);
  const [dx, dy] = [CENTRE - 4 * RUGBY_CENTRE, FLOOR - 4 * RUGBY_FOOT];
  const move = (p: P): P => [p[0] + dx, p[1] + dy];
  const reach = view === 'side' ? 1 : 0.82;
  const leg = (l: Leg): Leg => {
    const hip = move(l.hip);
    const pull = (p: P): P => [hip[0] + (p[0] - l.hip[0]) * reach, p[1] + dy];
    return { ...l, hip, knee: pull(l.knee), ankle: pull(l.ankle) };
  };
  return {
    hip: move(q.hip), neck: move(q.neck), near: leg(q.near), far: leg(q.far),
    nearArm: runningArm(move(q.carry.shoulder), view, beat, true, a.build),
    farArm: runningArm(move(q.free.shoulder), view, beat, false, a.build),
    ball: move(q.centre), spin: 0, twist: q.twist ?? 0, tilt: 0, headAngle: 0, headLift: q.headLift ?? 0, hairSway: q.hairSway ?? 0,
  };
}

/** The same stride with nothing left in it: bent over it, head down, the arms hanging and hardly swinging. */
function trudge(a: ChibiLook, view: View, beat: number): Pose {
  const q = run(a, view, beat);
  const [dx, dy] = [7, 6];
  const hang = (arm: Arm): Arm => {
    const shoulder = sum(arm.shoulder, dx, dy);
    const wrist = sum(shoulder, (arm.wrist[0] - arm.shoulder[0]) * 0.4, 31);
    const elbow = joint(shoulder, wrist, 17.5, [-1, 0.2]);
    return { ...arm, shoulder, elbow, wrist, aim: along(elbow, wrist) };
  };
  return { ...q, neck: sum(q.neck, dx, dy), nearArm: hang(q.nearArm), farArm: hang(q.farArm), headLift: q.headLift + 5, mouth: 'parted' };
}

/** The bounce over the twelve beats: 0 in the hand, 1 on the floor. It leaves the hand pushed and comes back slowing. */
export function bounce(beat: number): number {
  const u = (((beat % 12) + 12) % 12) / 12;
  if (u < 0.12 || u > 0.94) return 0;
  const t = (u - 0.12) / 0.82;
  const floor = (0.5 - 0.12) / 0.82;
  return t < floor ? (t / floor) ** 1.35 : 1 - ((t - floor) / (1 - floor)) ** 0.72;
}

// From the front the free elbow sits outside the ribs, and the hand comes
// back in. As the ball crosses the middle both hands lower to meet it.
function frontHandle(shoulder: P, side: number, active: boolean, ball: P, hip: P, beat: number, pushWrist?: P): Arm {
  const reach = Math.min(1, Math.abs(ball[0] - CENTRE) / 32);
  const lift = Math.cos(beat * Math.PI / 6) * side;
  const ready: P = [CENTRE + 17 * side, hip[1] - 5];
  const target: P = active
    ? pushWrist ?? [ball[0] - 7 * side, Math.min(ball[1] - 18, hip[1] - 5)]
    : sum(shoulder, (1 + lift) * side, 12 - 2 * lift);
  const wrist = mid(ready, target, reach);
  const out = (wrist[0] - shoulder[0]) * side;
  const bend = mixNum(12, active ? Math.max(out * 0.35 - 6, out - 20) : 14 + lift, reach);
  // Lift the elbow as the forearm turns down through the transfer.
  const liftElbow = active ? 4 * Math.sin(reach * Math.PI) : 0;
  const elbow = sum(shoulder, bend * side, 20 - Math.abs(bend) * 0.23 - liftElbow);
  const aim = 90 + side * reach * (active ? -70 + 36 * bounce(beat) : 106 + 9 * lift);
  return { shoulder, elbow, wrist, hand: active ? 'palm' : 'guard', aim, layer: 'top' };
}

// Both hands ready, the free forearm guarding the bounce. Switch which hand
// follows the ball only at the floor, while both palms are open.
function lowHandle(base: Pose, ball: P, dir: number, beat: number, view: View, pushWrist?: P): Pose {
  const arm = (side: number, shoulder: P): Arm => {
    const active = side === dir;
    if (view === 'front') return frontHandle(shoulder, side, active, ball, base.hip, beat, pushWrist);
    const reach = Math.min(1, Math.abs(ball[0] - CENTRE) / 28);
    // Keep the guard up and the elbow inside the hand. As the ball crosses
    // the chest both hands pass through the same low, relaxed ready pose.
    const profile = view === 'side' && side < 0;
    const lift = Math.cos(beat * Math.PI / 6) * side * (pushWrist ? 1.6 : 1);
    const target: P = active
      ? pushWrist ?? [ball[0] - 5 * side, Math.min(ball[1] - 15, base.hip[1] - 6)]
      : sum(shoulder, profile ? 5 + 4 * lift : (11 + 3 * lift) * side, 12 - 4 * lift);
    const wrist = mid([CENTRE + 16 * side, base.hip[1] - 10], target, reach);
    const guard = active ? 0 : reach;
    // A projected bend towards the ribs avoids flipping the elbow when
    // the hand passes directly below the shoulder.
    const reachX = (wrist[0] - shoulder[0]) * side;
    const dx = side * Math.max(reachX * 0.4 - 7, reachX - 20);
    const bend = mixNum(dx, profile ? -13 + lift * 3 : (lift * 2 - 4) * side, guard);
    const elbow = sum(shoulder, bend, 20 - Math.max(0, Math.abs(bend) - 4) * 0.5);
    const aim = pushWrist && active
      ? 14 + 24 * Math.min(1, 2 * bounce(beat))
      : mixNum(side === 1 ? 30 : 150, side === 1 || profile ? 4 : 176, guard);
    return {
      shoulder, wrist, elbow, hand: active ? 'palm' : 'open',
      aim, layer: 'top',
    };
  };
  return { ...base, ball, spin: 0.4 + bounce(beat) * 1.4, nearArm: arm(-1, base.nearArm.shoulder), farArm: arm(1, base.farArm.shoulder) };
}

/** Load the outside foot, drop the shoulder and spring out the other side.
 * The normal bounce still reaches the floor on beat six, in time with the sound. */
function crossover(a: ChibiLook, view: View, base: Pose, beat: number, from: number): Pose {
  const plant = solve(a, view, {
    dip: 17, lean: from * (6 - beat) * 2, tilt: from * (6 - beat) * 2,
    near: [-34, 0, -6], far: [34, 0, 6], nearArm: HANG_NEAR, farArm: HANG_FAR,
  });
  const body = blend(base, plant, Math.min(1, beat / 4, (12 - beat) / 4));
  const t = Math.max(-1, Math.min(1, (6 - beat) / 4));
  const x = CENTRE + from * t * (view === 'side' ? 32 : 42);
  const ball: P = [x, mixNum(body.hip[1], FLOOR - 14, bounce(beat))];
  return lowHandle(body, ball, beat < 6 ? from : -from, beat, view);
}

/** One hand on the bounce ahead of him, the other arm guarding the bounce. */
function dribble(a: ChibiLook, view: View, beat: number, moving: boolean, handle: HooperPicture['handle']): Pose {
  const side = view === 'side';
  const base = moving ? run(a, view, beat) : solve(a, view, {
    dip: 11 + Math.round(2 * bounce(beat)), lean: 9, near: [-21, 0, 0], far: [22, 0, 0],
    nearArm: HANG_NEAR, farArm: HANG_FAR,
  });
  if (handle === 'cross' || handle === 'reverse') return crossover(a, view, base, beat, handle === 'cross' ? 1 : -1);
  if (handle === 'off' || handle === 'shield') {
    const dir = handle === 'off' ? -1 : 1;
    const x = CENTRE + dir * (side ? 32 : 39);
    const top = base.hip[1] + 4;
    const ball: P = [x, mixNum(top, FLOOR - 14, bounce(beat))];
    return lowHandle(base, ball, dir, beat, view);
  }
  // Push the first two strides out into open court. Stretch the leading foot
  // on the swing, without shifting the point at which it meets the floor.
  if (handle === 'push') {
    for (const leg of [base.near, base.far]) {
      const reach = Math.max(0, leg.ankle[0] - CENTRE) * 0.24;
      leg.ankle = sum(leg.ankle, reach, 0);
      leg.knee = sum(leg.knee, 0.6 * reach, -0.35 * reach);
    }
  }
  // Waist high at the top; the hand rides it down a little way, waits, and takes it back.
  const down = bounce(beat);
  const top = base.hip[1] - 5;
  const x = base.neck[0] + (side ? 32 : 40) + (handle === 'push' ? 9 + 10 * down : 0);
  const ball: P = [x + (moving ? 3 : 1) * down, top + (FLOOR - 14 - top) * down];
  const wristY = Math.min(top - 15 + 11 * Math.min(1, 1.6 * down), ball[1] - 15);
  // Keep the pushing hand through stops, starts and crossover entry, even
  // in profile. On a long push the ball travels beyond the fingertips.
  const wrist: P = [Math.min(x - 8, base.farArm.shoulder[0] + 33), wristY];
  return lowHandle(base, ball, 1, beat, view, wrist);
}

/** A planted chest tap or an open-armed skip, on the existing eight celebration beats. */
function cheer(a: ChibiLook, view: View, f: number): Pose {
  const side = view === 'side';
  const back = view === 'back';
  if (a.motion?.action === 'power') {
    const tap = [0, 0.25, 0.7, 1, 1, 0.65, 0.25, 0][f]!;
    return solve(a, view, {
      dip: 10 - 8 * tap, lean: 6 - 11 * tap, tilt: -7 * tap, head: 10 - 18 * tap,
      near: [-25, 0, 0], far: [25, 0, 0], mouth: tap > 0.6 ? 'parted' : 'smile',
      nearArm: {
        to: [side ? 26 - 6 * tap : -19 + 42 * tap, 24 - 18 * tap],
        hand: 'fist', aim: -38, bend: [-1, 1], half: 18,
      },
      farArm: { to: [19 + 5 * tap, 23 - 16 * tap], hand: 'fist', bend: [0.6, 1], layer: back ? 'over' : 'behind' },
    });
  }
  const jump = [0, 0.2, 0.75, 1, 0.9, 0.5, 0.1, 0][f]!;
  const spread = (side ? 36 : 29) + 9 * jump;
  return solve(a, view, {
    dip: 9 - 15 * jump, lean: 4 - 7 * jump, tilt: 6 * jump, head: -8 * jump, mouth: 'smile',
    near: [-17 - 9 * jump, 24 * jump, 36 * jump], far: [18, 11 * jump, 18 * jump],
    nearArm: { to: [-spread, 21 - 37 * jump], hand: 'open', bend: [-1, 1], aim: 170 + 40 * jump, layer: back ? 'over' : 'top' },
    farArm: { to: [spread - 7 * jump, 16 - 46 * jump], hand: 'open', bend: [1, 1], aim: 10 - 70 * jump, layer: back ? 'over' : 'behind' },
  });
}

/** His weight is still going the wrong way. Catch it on the wide foot, whip
 * the shoulders round, then throw the arms back into the player's own stride. */
function recover(a: ChibiLook, view: View, step: number): Pose {
  const power = a.motion?.action === 'power';
  const quick = a.motion?.action === 'spark';
  const spring = a.motion?.action === 'spring';
  const width = power ? 6 : quick ? -3 : 0;
  const plant = step === 1;
  const turn = step === 2;
  const reach = spring ? 13 : quick ? 7 : 0;
  const side = view === 'side';
  return solve(a, view, {
    shift: turn ? 3 : plant ? -4 : -7,
    dip: (plant ? 19 : turn ? 13 : 7) + (power ? 3 : 0),
    lean: turn ? (side ? 20 : 12) : plant ? 5 : -5,
    tilt: turn ? 7 : plant ? 1 : -8, head: turn ? 8 : plant ? 0 : -9,
    near: [turn ? -31 : plant ? -30 - width : -27 - width, turn ? 4 : 0, turn ? 22 : 0],
    far: [turn ? 15 : plant ? 32 + width : 20 + width, plant ? 0 : 6, turn ? -14 : 0],
    nearArm: {
      to: turn ? [-34, 13] : plant ? [-29, 18] : [-31, -6 - reach],
      hand: 'open', bend: [-1, 1], layer: view === 'back' ? 'over' : 'top',
    },
    farArm: {
      to: turn ? [side ? 31 : 23, quick ? -14 : -3] : plant ? [29, 9] : [28, -13 - reach],
      hand: turn ? 'fist' : 'open', bend: [0.3, 1], layer: 'over',
    },
  });
}

// The trailing forearm points almost opposite the running one. Sweep
// through the low point of the swing so the fist can't cross the elbow.
function swingForearm(arm: Arm, from: Arm, to: Arm, t: number): void {
  const angle = (a: Arm) => Math.atan2(a.wrist[0] - a.elbow[0], a.wrist[1] - a.elbow[1]);
  const length = (a: Arm) => Math.hypot(a.wrist[0] - a.elbow[0], a.wrist[1] - a.elbow[1]);
  const flex = (a: Arm) => a.aim - along(a.elbow, a.wrist);
  const theta = mixNum(angle(from), angle(to), t);
  const r = mixNum(length(from), length(to), t);
  arm.wrist = sum(arm.elbow, r * Math.sin(theta), r * Math.cos(theta));
  arm.aim = along(arm.elbow, arm.wrist) + mixNum(flex(from), flex(to), t);
}

/** Move a wrist with its elbow still folded towards the original bend. */
function moveWrist(arm: Arm, dx: number, dy: number): void {
  const bend: P = [arm.elbow[0] - arm.shoulder[0], arm.elbow[1] - arm.shoulder[1]];
  arm.wrist = sum(arm.wrist, dx, dy);
  arm.elbow = joint(arm.shoulder, arm.wrist, 20.5, bend);
}

/** Carry the grip's elbow arc through a turn. Solving the joint anew as
 * the wrist crosses the shoulder can put the elbow on the opposite side. */
function tuckWrist(arm: Arm, dx: number): void {
  const { shoulder, wrist, elbow } = arm;
  const bend = elbow[0] - (shoulder[0] + wrist[0]) / 2;
  arm.wrist = sum(wrist, dx, 0);
  const x = arm.wrist[0] - shoulder[0], y = arm.wrist[1] - shoulder[1];
  // Follow the midpoint. At full reach (two 20.5-texel segments) project
  // along the arm to keep the lengths balanced. Ease off as the wrist
  // folds into the body, where rotating around the shoulder is unstable.
  const reach2 = x * x + y * y;
  const slide = dx * bend * reach2 / Math.max(41 * 41, reach2) ** 2;
  arm.elbow = sum(elbow, dx / 2 - slide * x, -slide * y);
  keepFold(arm, 9);
}

/** Keep the underlying feet, even when turning to get back on defence. A
 * rejected shooter can wince on the way down, but his landing owns both arms. */
function respond(a: ChibiLook, p: HooperPicture, base: Pose): Pose {
  const response = p.response!;
  const g = gestureFor(a.motion?.reaction, response);
  const t = g.strength;
  if (!t) return base;
  const face = { mouth: g.mouth, brows: g.eyes };
  if (response.faceOnly || p.anim === 'layup' || p.anim === 'jumpShot') return { ...base, ...face };
  const body = sum(base.neck, g.lean * t, g.drop * t);
  const followThrough = a.motion?.reaction === 'showman' && response.kind === 'score';
  const shootingSide = response.hand === 'near' ? -1 : 1;
  const arm = (start: Arm, [x, y, hand, aim]: typeof g.near, side: number): Arm => {
    const high = y < -25;
    const trailing = followThrough && p.view === 'side' && side === shootingSide && side < 0;
    const shift = g.lean + (high ? 6 * side : 0);
    const drop = g.drop + side * g.tilt * 0.3 - (high && !trailing ? 6 : 0);
    const shoulder = sum(start.shoulder, shift * t, drop * t);
    // Only the shooting arm holds the finish. Carry the spare arm's swing
    // with its shoulder as the scorer leans into the turn.
    if (followThrough && side !== shootingSide) {
      return { ...start, shoulder, elbow: sum(start.elbow, shift * t, drop * t), wrist: sum(start.wrist, shift * t, drop * t) };
    }
    // Pass outside the shoulder on the way up and down. A straight blend
    // from the running fist to the raised wrist can cut through the head.
    if (followThrough && (response.beat === 0 || response.beat === 6)) {
      const wrist = sum(shoulder, side * (p.view === 'side' ? 24 : 19), response.tired ? 12 : 3);
      return { shoulder, wrist, elbow: joint(shoulder, wrist, 19, [side, 1]), hand, aim: side < 0 ? 125 : 55, layer: 'over' };
    }
    // In profile the shoulders sit closer together. Keep the upright
    // forearm clear of the cheek without stretching either half.
    const reach = p.view === 'side' && y < 0 ? x + side * 7 : x;
    // A raised trailing shoulder would disappear into the hair. Keep it
    // on the shirt and let the elbow come down before the wrist unfolds.
    if (trailing) y = Math.max(y, response.beat === 5 ? -20 : -30);
    const scale = Math.min(1, 41 / Math.hypot(reach, y));
    const target = sum(start.shoulder, shift, drop);
    const wrist = sum(target, reach * scale, y * scale);
    const bend = y > 26 ? 17.5 : 20.5;
    // In profile the forward fist folds over the elbow. Flaring it out
    // instead would reverse the arm at the back of the running swing.
    const under = p.view === 'side' && reach > 0 && y > 0;
    const elbow = joint(target, wrist, bend, [under ? 0 : side, 1]);
    const layer = p.view === 'back' && x * side < 0 ? 'behind' : 'over';
    // Solve the gesture once at full extension. Solving a fresh elbow at
    // every intermediate wrist position can send it through the ribs.
    const end: Arm = { shoulder: target, wrist, elbow, hand, aim, layer };
    return t === 1 ? end : swingArm(start, end, t);
  };
  return {
    ...base, ...face, neck: body, tilt: base.tilt + g.tilt * t, headAngle: base.headAngle + g.chin * t,
    headLift: base.headLift + Math.max(0, g.chin) * 0.3 * t,
    nearArm: arm(base.nearArm, g.near, -1), farArm: arm(base.farArm, g.far, 1),
  };
}

// Lift the chin through the first push, hold the rim in sight as the ball
// hits the floor and settle as it comes back. Apply this after the player's
// own handle so the two wrists and the ball stay exactly on that bounce.
function findRing(q: Pose, form: ChibiLook['shotForm'], beat: number): Pose {
  const rise = [0, 0.12, 0.38, 0.7, 0.92, 1, 1, 1, 0.92, 0.7, 0.38, 0.12][beat]!;
  if (!rise) return q;
  // A compact shooter leans into the look. A tall release starts by opening the chest.
  const dx = (form === 'snap' ? 5 : form === 'high' ? -4 : 0) * rise;
  const dy = (form === 'snap' ? 1 : form === 'high' ? -6 : -3) * rise;
  const shoulder = (a: Arm): Arm => ({
    ...a, shoulder: sum(a.shoulder, dx, dy), elbow: sum(a.elbow, dx / 2, dy / 2),
  });
  return {
    ...q, neck: sum(q.neck, dx, dy), nearArm: shoulder(q.nearArm), farArm: shoulder(q.farArm),
    headAngle: mixNum(q.headAngle, form === 'snap' ? -18 : -13, rise), headLift: q.headLift - 2 * rise,
  };
}

// A grip can take a wrist from the waist to above the head in six drawings.
// If a segment reverses, a straight blend may carry the elbow right through
// its other end. Bow that path around the joint, leaving both grips exact.
function gripElbow(start: Arm, end: Arm, arm: Arm, t: number, outside: number): void {
  for (const joint of ['shoulder', 'wrist'] as const) {
    const ax = start.elbow[0] - start[joint][0], ay = start.elbow[1] - start[joint][1];
    const bx = end.elbow[0] - end[joint][0], by = end.elbow[1] - end[joint][1];
    if (ax * bx + ay * by >= 0) continue;
    // Signed distance from the joint to the elbow's path. Prefer the
    // outside of the body when they line up within a drawing texel.
    const nx = ay - by, ny = bx - ax;
    const d = Math.hypot(nx, ny);
    const gap = (ax * nx + ay * ny) / d;
    const way = Math.abs(gap) < 1 ? outside * Math.sign(nx) : Math.sign(gap);
    const arc = way * Math.max(0, 12 - Math.abs(gap)) * 4 * t * (1 - t) / d;
    arm.elbow = sum(arm.elbow, arc * nx, arc * ny);
  }
}

/** The joints for a picture. A pure function: the same look and picture, the same pose. */
export function hooperPose(a: ChibiLook, p: HooperPicture): Pose {
  const finish = p.anim === 'celebrate' && p.response ? solve(a, p.view, { nearArm: HANG_NEAR, farArm: HANG_FAR }) : action(a, p);
  const g = p.grip;
  const from = g && basePose(a, { ...p, anim: g.from }, g.frame);
  if (from && p.anim === 'dunkHang') {
    // Follow the ball down to the rim. A through-the-legs finish uses
    // the opposite wrist. Keep a balancing arm away from the ball.
    for (const arm of [from.nearArm, from.farArm]) {
      if (Math.hypot(arm.wrist[0] - from.ball[0], arm.wrist[1] - from.ball[1]) > 20) continue;
      const dx = (from.ball[0] - arm.wrist[0]) / 2;
      const dy = from.ball[1] + 20 - arm.wrist[1];
      if (arm === from.nearArm && from.ball[0] > from.neck[0]) {
        // The rim takes his weight. Continue the stroke forward as
        // the fingers roll over it, keeping the elbow above the brow.
        arm.wrist = sum(arm.wrist, dx, dy);
        if (p.view === 'back') arm.elbow = sum(arm.elbow, 0, dy / 2);
        else {
          arm.elbow = sum(arm.elbow, 10, 2);
          arm.shoulder = sum(arm.shoulder, 0, -2);
          from.headLift += 2;
        }
      } else moveWrist(arm, dx, dy);
      arm.hand = 'palm';
      arm.aim = 75;
    }
  }
  const base = from ? blend(from, finish, g.step / 6) : finish;
  if (from && g.step > 0 && g.step < 6 && dunking(p.anim)) {
    gripElbow(from.nearArm, finish.nearArm, base.nearArm, g.step / 6, -1);
    gripElbow(from.farArm, finish.farArm, base.farArm, g.step / 6, 1);
    if (p.view !== 'back' && p.anim === 'dunkHang' && rimStroke(g.from, g.frame) === 'strike') {
      // Swing underneath the hand before spreading the elbows.
      const t = g.step / 6;
      base.nearArm.elbow = sum(base.nearArm.elbow, 0, -20 * t * (1 - t));
    }
  }
  if (p.tuck) {
    const dx = (CENTRE - base.ball[0]) * p.tuck / 6;
    for (const arm of [base.nearArm, base.farArm]) {
      // Leave a balancing arm free. Only a hand on the ball follows it.
      if (Math.hypot(arm.wrist[0] - base.ball[0], arm.wrist[1] - base.ball[1]) <= 20) tuckWrist(arm, dx);
    }
    base.ball = sum(base.ball, dx, 0);
  }
  if (p.entry && g?.from !== 'hold' && (p.anim === 'layup' || p.anim === 'jumpShot')) {
    const from: P = [CENTRE + Math.sign(p.entry) * (p.left ? -9 : 9), FLOOR - 44];
    const ball = mid(base.ball, from, Math.abs(p.entry));
    for (const arm of [base.nearArm, base.farArm]) {
      moveWrist(arm, ball[0] - base.ball[0], ball[1] - base.ball[1]);
      arm.layer = 'top';
    }
    base.ball = ball;
  }
  if (p.weight) return weightPose(a, p, base, k => solve(a, p.view, k), blend, moveWrist);
  if (p.response && !p.ball && !p.signal && !p.grip && p.recovery === undefined &&
      (p.anim === 'celebrate' || p.anim === 'idle' || p.anim === 'spent' || p.anim === 'run' || p.anim === 'trudge'
        || p.anim === 'layup' || p.anim === 'jumpShot')) return respond(a, p, base);
  return p.atLine && p.anim === 'dribble' ? findRing(base, a.shotForm, reel(p.anim, p.frame)) : base;
}

function action(a: ChibiLook, p: HooperPicture): Pose {
  const f = reel(p.anim, p.frame);
  if (p.anim === 'celebrate' && (a.motion?.action === 'power' || a.motion?.action === 'spring')) return cheer(a, p.view, f);
  if (p.recovery !== undefined && p.anim === 'defend') {
    const balance = recover(a, p.view, p.recovery);
    const turn = p.flair === 'bite' ? bitePose(balance, p) : balance;
    if (!p.slide || !p.moving) return turn;
    // The trailing shoe still has to grip the floor while the shoulders turn.
    const feet = shuffle(a, p.view, f, p.slide);
    return { ...turn, hip: feet.hip, near: feet.near, far: feet.far };
  }
  if (p.flair && (p.anim === 'jumpShot' || p.anim === 'layup')) {
    const pose = (frame: number): Pose => {
      const k = shotKey(p, frame);
      const q = k ? pickup(a, p, k) : basePose(a, p, frame);
      if (k && !p.handle && (frame < 2 || (p.flair === 'stepBack' && frame === 2))) chestGrip(q);
      return runnerFinish(q, p, frame);
    };
    return p.rising ? liftArc(blend(pose(f), pose(f + 1), 0.5), p, f) : pose(f);
  }
  const base = basePose(a, p, f);
  if (p.anim === 'jumpShot' && f === 7 && a.motion?.reaction === 'showman' && a.shotForm === 'standard') {
    // High and snap releases already keep the wrist up on landing.
    const hand = basePose(a, p, 6).nearArm;
    const shoulder = base.nearArm.shoulder;
    const move = (q: P) => sum(q, shoulder[0] - hand.shoulder[0], shoulder[1] - hand.shoulder[1]);
    base.nearArm = { ...hand, shoulder, elbow: move(hand.elbow), wrist: move(hand.wrist) };
  }
  if (p.anim === 'rebound' && f === FRAMES.rebound - 1 && p.ball) {
    // Lead the ball down into the chest. Letting the elbow flare back
    // up here would leave it to fall on its own as the grip settles.
    const landed = actionPose(base, a.motion?.action, p.anim, p.view, f);
    landed.farArm.elbow = sum(landed.farArm.shoulder, 16, 13);
    return landed;
  }
  if (p.anim === 'rebound' && f === FRAMES.rebound - 1 && !p.ball) {
    // Meet a floor pickup at the same low tuck as the first held
    // frame. Keep the fingers apart until the award.
    moveWrist(base.nearArm, -8, -2);
    moveWrist(base.farArm, 8, -2);
    base.nearArm.hand = base.farArm.hand = 'open';
  }
  if (dunking(p.anim) && p.anim !== 'dunkHang' && !holding(p)) {
    // A miss leaves the exact grip open. Follow the ball down without
    // the smile or clenched fists of a scoring reaction.
    base.nearArm.hand = base.farArm.hand = 'open';
    base.mouth = 'parted';
  }
  const running = p.anim === 'run' && a.motion ? stridePose(base, a.motion.stride, p.view, f) : base;
  const stride = p.pivot && (p.anim === 'run' || p.anim === 'trudge') ? uprightStride(running) : running;
  if (p.recovery !== undefined && (p.anim === 'run' || p.anim === 'trudge')) {
    // Keep the full running stride under the shoulder turn, including both foot plants.
    const turn = recover(a, p.view, 2);
    const t = (6 - p.recovery) * 0.19;
    const chase = blend(stride, turn, t);
    swingForearm(chase.nearArm, stride.nearArm, turn.nearArm, t);
    swingForearm(chase.farArm, stride.farArm, turn.farArm, t);
    return { ...chase, hip: stride.hip, near: stride.near, far: stride.far };
  }
  if (p.exit) {
    // Turn the head first. The palms open in disbelief, then the arms
    // fall with the shoulders. Retain the moving player's own footfalls.
    const pose = (exit: HooperPicture['exit']) => {
      const appeal = exit === 'appeal';
      const drop = exit === 'drop';
      const breath = exit === 'breath';
      return solve(a, p.view, {
        lean: drop ? 10 : breath ? 6 : 1,
        stretch: drop ? -9 : breath ? -3 : 2,
        head: drop ? 17 : breath ? 5 : -12, nod: drop ? 5 : 0,
        tilt: appeal ? -7 : drop ? 5 : 0,
        mouth: drop ? 'closed' : 'parted',
        nearArm: appeal ? { to: [-33, -4], bend: [-1, 1], hand: 'open', aim: -130 } : HANG_NEAR,
        farArm: appeal ? { to: [33, 3], bend: [1, 1], hand: 'open', aim: -36 } : HANG_FAR,
      });
    };
    const end = pose(p.exit);
    let upper = end;
    if (p.exitStep) {
      const start = pose(p.exit === 'appeal' ? 'glance' : 'appeal');
      const t = p.exitStep / 4;
      upper = blend(start, end, t);
      upper.nearArm = swingArm(start.nearArm, end.nearArm, t);
      upper.farArm = swingArm(start.farArm, end.farArm, t);
    }
    return { ...upper, hip: stride.hip, near: stride.near, far: stride.far };
  }
  if (p.signal) return signalPose(stride, p.signal, p.view);
  if (p.anim === 'dribble') {
    // The initial push, protection and hand change have their own paths.
    const pose = a.motion && !p.handle && p.entry === undefined ? handlePose(base, a.motion.handle, p.view, f) : base;
    if (p.view === 'front' && (p.handle === 'shield' || p.handle === 'cross' || p.handle === 'reverse') && pose.farArm.hand === 'palm') {
      // Keep the elbow outside the protected grip through the hand change.
      // As the palm pushes down, lift the elbow before drawing it inward.
      const arm = pose.farArm;
      const drop = arm.wrist[1] - arm.shoulder[1];
      const down = Math.max(0, (drop - 15) / 8);
      const width = Math.min(17, arm.wrist[0] - arm.shoulder[0] + 10, drop + 1);
      const grip = sum(arm.shoulder, Math.max(2, width - 9 * down ** 2), 21 - 10 * Math.min(1, 2 * down));
      arm.elbow = p.entry === undefined ? grip : mid(arm.elbow, grip, f / 3);
    }
    return p.pivot && !p.flair ? dribbleTurn(pose) : pose;
  }
  if (!a.motion || p.anim === 'run' || p.anim === 'trudge') return stride;
  return actionPose(base, a.motion.action, p.anim, p.view, f);
}

// Draw the last low bounce through the middle even with the weight off centre.
function pickup(a: ChibiLook, p: HooperPicture, base: Key): Pose {
  if (p.handle !== 'scoop' && p.handle !== 'centre') return solve(a, p.view, base);
  const first = p.handle === 'scoop';
  if (p.view === 'back' && !dunking(p.anim)) {
    // Sit to the inside of the grip so it can peek past the hip without
    // painting either arm across the back number.
    const grip = solve(a, p.view, {
      ...base, lean: first ? 10 : -6, ball: [first ? -36 : 24, first ? 39 : 28],
      nearArm: first ? { to: 'ball', grip: [10, -12], aim: 125 } : { to: 'ball', grip: [-14, 1], aim: -12 },
      farArm: { to: 'ball', grip: [14, 0], aim: 175 },
    });
    if (first) grip.nearArm.elbow = sum(grip.neck, -34, 17);
    return first ? grip : chestGrip(grip);
  }
  const grip = solve(a, p.view, {
    ...base, ball: [(first ? -19 : 12) - (base.lean ?? 3) - (base.shift ?? 0), first ? 38 : 28],
    nearArm: { to: 'ball', grip: [-14, 1], aim: -12, layer: 'top', ...(!dunking(p.anim) && { bend: [0, 1] as P }) },
    farArm: { to: 'ball', grip: [14, 0], aim: 175, layer: 'top' },
  });
  // Unfold down to a low bounce. A shot entering from a previous
  // grip already has the ball at the chest on the first picture.
  return (first && !p.entry) || dunking(p.anim) ? grip : chestGrip(grip);
}

/** The inside arm leads. Keep the free hand low, swing the elbow outside
 * the cheek and flick the fingers through the tip. The contact key names
 * the centre of the loose ball. Only the jump changes with height. */
function jumpBall(frame: number, power: boolean, back: boolean): Key {
  const reach = (x: number, y: number, aim: number): Hand => ({
    to: [x, y], hand: 'open', bend: [0, 1], layer: 'over', aim,
  });
  const off = (x: number, y: number): Hand => ({
    to: [x, y], hand: 'guard', bend: [0, 1], layer: 'over', aim: 130,
  });
  const loaded: Key = {
    square: true, near: [-19, 0, 0], far: [19, 0, 0], lean: 0, head: -8,
    dip: power ? 21 : 15, nearArm: off(-19, 14), farArm: reach(12, 18, 68),
  };
  const up: Key = {
    near: [-13, 7, 36], far: [14, 10, 32], lean: 1, tilt: -5, head: -10, mouth: 'parted',
    nearArm: off(-22, 18), farArm: reach(13, -24, -80),
  };
  switch (frame) {
    case 0: return { ...loaded, dip: 4, nearArm: off(-8, 28), farArm: reach(7, 27, 80) };
    case 1: return { ...loaded, dip: power ? 13 : 9, nearArm: off(-14, 22), farArm: reach(9, 22, 72) };
    case 2: return loaded;
    case 3: return { ...loaded, dip: 10, nearArm: off(-24, 9), farArm: reach(17, 8, 8) };
    case 4: return { ...loaded, dip: 4, nearArm: off(-26, 8), farArm: reach(21, 0, -38) };
    case 5: return { ...up, dip: 2, nearArm: off(-28, 9), farArm: reach(20, -9, -60) };
    case 6: return { ...up, nearArm: off(-25, 14), farArm: reach(16, -18, -74) };
    case 7: return up;
    case TIP_TOUCH: return {
      ...up, dip: -3, lean: 2, stretch: 3, tilt: -10, ball: [52, -54], nearArm: off(-16, 26),
      farArm: { to: 'ball', grip: back ? [-7, 32] : [-15, 26], bend: [1, 0], hand: 'open', layer: 'top', aim: back ? -80 : -60 },
    };
    case 9: return { ...up, dip: -3, stretch: 2, tilt: -9, nearArm: off(-16, 24), farArm: back ? reach(23, -31, -100) : reach(22, -32, -32) };
    case 10: return { ...up, dip: -1, nearArm: off(-18, 22), farArm: back ? reach(19, -29, -120) : reach(26, -26, -6) };
    case 11: return { ...up, nearArm: off(-24, 17), farArm: back ? reach(21, -12, -72) : reach(27, -14, 15) };
    case 12: return { ...up, dip: 2, head: -4, nearArm: off(-23, 14), farArm: reach(24, 0, 38) };
    case 13: return { ...loaded, dip: 6, head: 0, nearArm: off(-18, 17), farArm: reach(21, 10, 48) };
    default: return { ...loaded, lean: 6, head: 1, dip: power ? 13 : 9, farArm: reach(15, 16, 58) };
  }
}

function basePose(a: ChibiLook, p: HooperPicture, f: number): Pose {
  if (p.anim === 'jumpBall') return solve(a, p.view, jumpBall(f, a.motion?.action === 'power', p.view === 'back'));
  if (screenAction(p.anim)) return screenPose(a, p.view, p.anim, f, p.moving);
  if (p.anim === 'run') return run(a, p.view, f);
  if (p.anim === 'trudge') return trudge(a, p.view, f);
  if (p.anim === 'contest' && p.challenge) {
    const pose = solve(a, p.view, contestKey(p.challenge, p.view, a.stature, f));
    return p.swat ? swatPose(pose, p.swat) : pose;
  }
  if (p.anim === 'defend' && p.seal) return seal(a, p.view, p.seal, f, p.moving);
  if (p.anim === 'dribble') {
    if (p.flair === 'breaker' || p.flair === 'spinMove') {
      const from = p.handle === 'off' || p.handle === 'reverse' ? -1 : 1;
      const body = solve(a, p.view, driveKey(p, f, from));
      const x = driveReach(p, f, from);
      const ball: P = [CENTRE + x, mixNum(body.hip[1] - 5, FLOOR - 14, bounce(f))];
      const hand = p.flair === 'spinMove' ? Math.sign(x) : f < 6 ? from : -from;
      return lowHandle(body, ball, hand, f, p.view);
    }
    const pose = dribble(a, p.view, f, p.moving, p.handle);
    if (p.entry === undefined || f >= 3) return pose;
    // Both hands guide the first push from the catch or shield to the
    // protected side. Leave the vertical bounce and the floor beat alone.
    const from = CENTRE + (p.left ? -32 : 32) * p.entry;
    const x = mixNum(from, pose.ball[0], (f + 1) / 4);
    return lowHandle(pose, [x, pose.ball[1]], x < CENTRE ? -1 : 1, f, p.view);
  }
  if (p.anim === 'defend') return p.slide ? shuffle(a, p.view, f, p.slide) : defend(a, p.view, f, p.moving);
  // A tip stops at full extension. Only a player who takes it draws it in.
  const frame = p.anim === 'steal' && p.swipe === 'tip' ? Math.min(f, 2) : f;
  const t = TIMING[p.anim]?.[frame] ?? 0;
  const k = keys(p.anim, p.view, a.stature, a.shotForm, p.swipe, p.contact);
  const i = Math.min(k.length - 1, Math.floor(t));
  if (p.handle === 'scoop' || p.handle === 'centre') return pickup(a, p, k[0]!);
  if ((p.anim === 'hold' || (p.anim === 'pass' && frame === 1)) && p.entry === 1) {
    // Let the shoulders sink with the knees while the fingers stay on the low ball.
    return solve(a, p.view, {
      ...k[0]!, dip: 16, lean: 8, ball: [p.view === 'front' ? 17 : 28, 39],
      farArm: { ...k[0]!.farArm, bend: [0, 1] },
    });
  }
  if ((p.anim === 'hold' || (p.anim === 'pass' && frame === 1)) && p.entry === 0) {
    const back = p.view === 'back';
    const shift = back ? -17 : 0;
    return chestGrip(solve(a, p.view, {
      ...k[0]!, shift, lean: back ? -5 : 0, dip: 10, ball: [back ? 22 : 0, 23],
      near: [-20 - shift, 0, 0], far: [19 - shift, 0, 0],
    }));
  }
  const from = solve(a, p.view, k[i]!);
  const pose = t === i ? from : blend(from, solve(a, p.view, k[i + 1]!), t - i);
  const stroke = rimStroke(p.anim, frame);
  if (p.view !== 'back' && stroke) {
    // Bring the shoulder up and tuck the chin. An elbow pinned beside
    // the ear doubles the forearm as the wrist crosses to the ring.
    const lift = stroke === 'lift', through = stroke === 'through', side = p.view === 'side';
    const arm = pose.nearArm;
    arm.shoulder = sum(arm.shoulder, side ? -4 : -1, lift ? -5 : -7);
    const advance = (side ? 6 : 0) + (through ? 6 : 0);
    arm.elbow = lift ? sum(pose.neck, side ? -15 : -20, -37) : sum(pose.neck, advance, through ? -41 : -43);
    pose.headLift += lift ? 3 : 6;
    if (through) arm.aim = along(arm.elbow, arm.wrist) + 50;
  }
  if (p.anim === 'rebound' && frame === 1) {
    // A straight blend from crouch to reach folds both elbows into the shoulders.
    const { nearArm, farArm } = pose;
    nearArm.elbow = joint(nearArm.shoulder, nearArm.wrist, 20.5, [-1, 0]);
    farArm.elbow = joint(farArm.shoulder, farArm.wrist, 20.5, [1, 0]);
  }
  if (p.anim === 'steal' && (p.swipe === 'pick' || (p.swipe === 'strip' && f > 0))) {
    // Once he has the ball, bring both elbows in with the grip.
    cradleElbow(pose.nearArm, -1);
    cradleElbow(pose.farArm, 1);
  }
  if (p.anim === 'receive' || p.anim === 'hold' || (p.anim === 'pass' && frame < 3) ||
      (p.anim === 'dunk' && frame === 0 && p.view === 'front')) return chestGrip(pose);
  if (p.anim === 'jumpShot' || p.anim === 'layup') {
    if (frame < 3) return chestGrip(pose);
    if (frame === 3) return raiseShot(pose, p);
    // Bend beside the temple at release, then drop the elbow before
    // the wrist. The high and snap releases hold their own follow-through.
    const side = p.view === 'side';
    if (frame === 4) pose.nearArm.elbow = sum(pose.neck, side ? -16 : -26, -30);
    if (p.anim === 'jumpShot' && a.shotForm === 'snap' && frame >= 5) {
      // Fold the wrist forward over the brow. The upper arm stays beside
      // the cheek through landing instead of following it into the hair.
      pose.nearArm.shoulder = sum(pose.nearArm.shoulder, side ? -4 : 0, -6);
      pose.nearArm.elbow = sum(pose.neck, side ? -18 : -26, -37);
    }
    if (p.anim === 'layup' || !a.shotForm || a.shotForm === 'standard') {
      if (frame === 5 && side) pose.nearArm.elbow = sum(pose.neck, -16, -30);
      if (frame === 6) pose.nearArm.elbow = sum(pose.neck, side ? -26 : -36, -5);
      if (frame === 7) pose.nearArm.elbow = sum(pose.neck, side ? -6 : -29, 19);
      if (frame === 7) pose.farArm.elbow = sum(pose.neck, side ? 19 : 31, 25);
    }
  }
  return p.anim === 'contest' && p.swat !== undefined ? swatPose(pose, p.swat) : pose;
}

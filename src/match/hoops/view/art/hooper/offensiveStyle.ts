// Drawing texels, before orientation. Keep the live foot, grip and jump
// timings. These keys are solved with the same bones as the ordinary shot.
import { sum } from '../../../../../labs/art/chibi/ink';
import type { HooperPicture } from './picture';
import type { Arm, Key, Pose } from './poses';

type Foot = NonNullable<Key['near']>;
type Hand = Key['nearArm'];
const ready: Hand = { to: [0, 24] };
const nearBall: Hand = { to: 'ball', grip: [-16, 6], aim: -20, layer: 'top' };
const farBall: Hand = { to: 'ball', grip: [16, 3], aim: 170, layer: 'top' };

/** While the weight is on this foot, let the body move over the toe. */
const plant = (p: HooperPicture, x: number, shift: number): Foot =>
  [x - shift + (p.plant?.x ?? 0), -(p.plant?.y ?? 0), 0];

/** The defender buys the fake with one low hand, catches his balance and
 * pulls the reach back in. Preserve both shoes of the live shuffle. */
export function bitePose(q: Pose, p: HooperPicture): Pose {
  const side = p.biteLeft ? -1 : 1;
  const reach = p.recovery === 0;
  const neck = sum(q.neck, side * 11, reach ? 5 : 2);
  const arm = (a: Arm, sign: number): Arm => {
    const out = sign === side;
    const shoulder = sum(a.shoulder, side * 11, out ? 10 : -1);
    const elbow = sum(shoulder, sign * (out ? 14 : 19), out ? 14 : -5);
    const wrist = out ? sum(shoulder, sign * (reach ? 32 : 21), reach ? 17 : 30)
      : sum(shoulder, sign * 31, reach ? -20 : -19);
    return { ...a, shoulder, elbow, wrist, aim: sign > 0 ? out ? 15 : -45 : out ? 165 : -135, layer: 'top' };
  };
  return {
    ...q, neck, headAngle: 15 * side, tilt: 14 * side, mouth: 'parted',
    nearArm: arm(q.nearArm, -1), farArm: arm(q.farArm, 1),
  };
}

/** First step forward, weight over the front foot. The back foot lands
 * under him before he straightens. The release and follow-through stay his. */
function stepBack(p: HooperPicture, f: number): Key | undefined {
  const side = p.view === 'side';
  const grip = { nearArm: nearBall, farArm: farBall };
  switch (f) {
    case 0: return {
      dip: 15, shift: 11, lean: 11, tilt: 6, head: 4, near: [-28, 8, 30], far: plant(p, 28, 11),
      ball: [side ? 12 : -7, 24], ...grip,
    };
    case 1: return {
      dip: 19, shift: -3, lean: 2, tilt: 1, head: -5, near: [-27, 5, -8], far: plant(p, 28, -3),
      ball: [side ? 19 : 2, 14], ...grip,
    };
    case 2: return {
      dip: 12, shift: -14, lean: -10, tilt: -9, head: -9, near: [-15, 0, 0], far: [29, 6, -13],
      ball: [side ? 32 : -9, -4], ...grip,
    };
    case 3: return {
      dip: 3, shift: -8, lean: -4, tilt: -4, head: -6, near: [-12, 1, 20], far: [23, 5, -6],
      ball: [side ? 43 : -30, -35],
      nearArm: { ...nearBall, grip: [-9, 14], bend: side ? [1, 1] : [-1, 0.1], aim: -60 },
      farArm: { ...farBall, layer: 'behind' },
    };
    default: return;
  }
}

/** Run onto the outside shoe, then raise the opposite knee. The scoop
 * starts palm-up at the waist. The floater peels the guide hand away early. */
function runner(p: HooperPicture, f: number): Key | undefined {
  const scoop = p.flair === 'scoop';
  const side = p.view === 'side';
  const pocket = side ? 24 : 9;
  const under: Hand = { to: 'ball', grip: [-6, 16], aim: -63, layer: 'top', bend: [-1, 0.2] };
  const balance: Hand = { to: [side ? 31 : 23, 19], hand: 'guard', aim: 26, bend: [1, 1], layer: 'behind' };
  switch (f) {
    case 0: return {
      dip: 13, lean: 13, shift: -5, tilt: 5, near: [-21, 8, 33], far: plant(p, 22, -5),
      ball: [pocket, 22], nearArm: nearBall, farArm: farBall,
    };
    case 1: return {
      dip: 10, lean: 7, shift: 2, tilt: 2, head: -5, near: [-9, 15, 18], far: plant(p, 22, 2),
      ball: scoop ? [pocket - 13, 31] : [side ? 28 : -5, 8], nearArm: nearBall, farArm: farBall,
    };
    case 2: return {
      dip: 3, lean: 5, tilt: -6, head: -7, near: [12, 24, -8], far: [-7, 1, 12],
      ball: scoop ? [side ? 36 : -26, 19] : [side ? 38 : -31, -16], nearArm: under, farArm: balance,
    };
    case 3: return {
      dip: -1, lean: scoop ? 9 : 4, tilt: -8, head: -6, near: [17, 29, -6], far: [-13, 2, 36],
      ball: scoop ? [side ? 44 : -35, -24] : [side ? 43 : -30, -41],
      nearArm: under, farArm: { ...balance, to: [27, 12] }, spin: 0.7,
    };
    default: return;
  }
}

export function shotKey(p: HooperPicture, f: number): Key | undefined {
  if (p.flair === 'stepBack') return stepBack(p, f);
  if (p.flair === 'floater' || p.flair === 'scoop') return runner(p, f);
  return;
}

/** Open the hand over the front of the rim. At frame four the original
 * grip and its wrist still own the release, including a blocked attempt. */
export function runnerFinish(q: Pose, p: HooperPicture, f: number): Pose {
  if (p.flair === 'stepBack' || f < 3 || f >= 7) return q;
  const float = p.flair === 'floater';
  const side = p.view === 'side';
  const a = q.nearArm;
  if (f === 3) {
    const elbow = sum(q.neck, side ? 22 : -38, float ? -6 : 7);
    return { ...q, nearArm: { ...a, elbow } };
  }
  const nearArm: Arm = f === 4 ? { ...a, elbow: sum(q.neck, side ? -12 : -26, -34) } : {
    ...a, hand: 'palm', aim: float ? 34 : 0,
    elbow: sum(q.neck, side ? -12 : -26, f === 5 ? -34 : -30),
    wrist: sum(q.neck, side ? 18 : 5, f === 5 ? -65 : -57), layer: 'top',
  };
  if (!float) return { ...q, nearArm };
  const trailing = f === 6;
  const s = q.farArm.shoulder;
  return {
    ...q, nearArm,
    farArm: { ...q.farArm, elbow: sum(s, 17, 12), wrist: sum(s, 29, trailing ? 23 : 9), hand: 'guard', aim: 18, layer: 'behind' },
    near: { ...q.near, knee: sum(q.hip, 19, 3), ankle: sum(q.near.ankle, trailing ? 13 : 23, trailing ? -10 : -26), angle: 4 },
    far: { ...q.far, knee: sum(q.hip, 0, 20), ankle: sum(q.far.ankle, -26, -4), angle: 40 },
  };
}

/** In profile a straight line from cheek to release would sweep the
 * forearm across the eyes. Turn the wrist around the brow with the ball. */
export function liftArc(pose: Pose, p: HooperPicture, f: number): Pose {
  if (f !== 3) return pose;
  const { neck, nearArm, farArm } = pose;
  // In the rear view the hand is behind the head. Arc the scoop over
  // the outside edge of the hair before closing onto the release grip.
  if (p.view === 'back' && p.flair === 'scoop') {
    return {
      ...pose, ball: sum(pose.ball, -8, -10),
      nearArm: { ...nearArm, wrist: sum(nearArm.wrist, -8, -10), elbow: sum(nearArm.elbow, -4, -5) },
    };
  }
  if (p.view !== 'side') return pose;
  const out = neck[0] + 33 - nearArm.wrist[0];
  return {
    ...pose, ball: sum(pose.ball, out, 0),
    nearArm: { ...nearArm, elbow: sum(neck, 30, -9), wrist: sum(nearArm.wrist, out, 0) },
    farArm: p.flair === 'stepBack' ? { ...farArm, wrist: sum(farArm.wrist, out, 0) } : farArm,
  };
}

// The outside shoe takes the load before the shoulders change direction.
// In the spin the hips turn first and the unweighted heel circles the pivot.
const shiftAcross = [1, 5, 10, 10, 7, 3, 0, -3, -7, -10, -6, -2];
const shoulder = [2, 8, 11, 12, 11, 8, 1, -5, -9, -12, -9, -3];
const sink = [9, 10, 13, 16, 19, 20, 19, 17, 14, 11, 7, 5];
const across = [0, 36, 50, 48, 36, 19, 0, -18, -36, -46, -46, -40];
const orbit = [0, 30, 37, 24, 4, -21, -35, -27, -8, 16, 33, 39];

// Alternate the shoes by distance, independent of the shoulder turn.
// Depth projects at half scale. Keep the first toe down for up to 32
// texels of travel, then swing the trailing heel through on each step.
function driveFoot(p: HooperPicture, side: number, first: boolean, shift: number): Foot {
  const { x, y } = p.plant ?? { x: 0, y: 0 };
  const step = 32;
  const strides = Math.hypot(x, y * 2) / step;
  const spin = p.flair === 'spinMove';
  const stance = side * (spin ? 15 : 24) - shift;
  if (first && strides < 1) return [stance + x, -y, 0];
  const t = strides % 1;
  const down = (Math.floor(strides) % 2 === 0) === first;
  const swing = down ? 0 : Math.sin(t * Math.PI);
  const lift = strides < 1 ? (1 - t) * 10 + 5 * swing : 13 * swing;
  // The first supporting shoe starts a half step further back than on
  // later strides. Bring it forward as it takes its first swing.
  const trail = strides < 2 ? (1 - t) * 0.5 : 0;
  const reach = down ? 0.5 - t : t - 0.5 - trail;
  const through = strides < 1 ? 0.5 : reach / strides;
  return [stance - x * through, lift + y * through, (spin ? 38 : 26) * swing];
}

export function driveKey(p: HooperPicture, f: number, from: number): Key {
  const spin = p.flair === 'spinMove';
  const shift = from * shiftAcross[f]! * (spin ? 0.6 : 1);
  const lean = from * shoulder[f]! * (spin ? 0.55 : 1);
  return {
    shift, lean, dip: sink[f]!, head: lean * 0.7, tilt: lean, square: true,
    near: driveFoot(p, -1, from < 0, shift), far: driveFoot(p, 1, from > 0, shift),
    nearArm: ready, farArm: ready,
  };
}

/** Horizontal path of the bounce. Centre the push between both hands so the
 * entry works from either previous grip. Swap hands at the floor on a fake.
 * Seen turning, the protected hand circles behind the hip and comes back. */
export function driveReach(p: HooperPicture, f: number, from: number): number {
  if (f === 0) return 7;
  return from * (p.flair === 'spinMove' ? orbit : across)[f]!;
}

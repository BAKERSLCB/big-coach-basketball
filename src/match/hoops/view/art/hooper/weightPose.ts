// Poses in drawing texels. The floor is the reference for a planted palm,
// even for the tallest build. Keep the player's own grip for a live shot,
// dribble or board. Those hands already have to meet the real flight.
import type { ChibiLook } from '../../../../../labs/art/chibi/identity';
import { sum, type P } from '../../../../../labs/art/chibi/ink';
import { BALL_R } from './kit';
import { PICKUP, type HooperPicture, type View, type Weight } from './picture';
import type { Arm, Key, Pose } from './poses';

type MoveWrist = (arm: Arm, dx: number, dy: number) => void;
type Solve = (k: Key) => Pose;
type Blend = (a: Pose, b: Pose, u: number) => Pose;

/** Fold at the knees, skid onto one hip, catch the fall on the outside
 * palm, then pull the near foot in under the body before pushing up. */
function charge(solve: Solve, blend: Blend, f: number): Pose {
  const set = () => solve({
    dip: 12, lean: -3, near: [-23, 0, 0], far: [20, 0, 0],
    nearArm: { to: [13, 17], hand: 'guard', aim: -48, layer: 'top' },
    farArm: { to: [-7, 15], hand: 'guard', aim: -120, layer: 'over' },
  });
  const skid = () => solve({
    dip: 21, lean: -21, shift: -5, stretch: -5, tilt: -13, head: -11, mouth: 'parted',
    near: [-9, 0, 7], far: [37, 6, -30],
    nearArm: { to: [-29, 13], hand: 'open', aim: 164, layer: 'top' },
    farArm: { to: [26, -17], hand: 'open', aim: -58, layer: 'over' },
  });
  const floor = () => {
    const q = solve({
      sat: 14, shift: -10, lean: -30, stretch: -15, tilt: -22, head: -24, mouth: 'parted',
      near: [25, 0, -28], far: [53, 2, -48],
      nearArm: { to: [-22, 15], hand: 'guard', aim: 168, half: 15, layer: 'top' },
      farArm: { to: [32, -6], hand: 'open', aim: -34, layer: 'over' },
    });
    // Both feet slid forward. Keep the bent knee above the floor.
    q.near.knee = sum(q.hip, 10, -17);
    q.far.knee = sum(q.hip, 31, -7);
    return q;
  };
  const gather = () => solve({
    sat: 21, shift: -7, lean: 5, stretch: -6, tilt: 4, head: 9,
    near: [-27, 7, 32], far: [34, 0, 0],
    nearArm: { to: [-20, 39], hand: 'guard', aim: 159, layer: 'top' },
    farArm: { to: [28, 8], hand: 'open', aim: 12, layer: 'over' },
  });
  const rise = () => solve({
    sat: 37, lean: 14, head: 5, near: [-29, 4, 23], far: [22, 0, 0],
    nearArm: { to: [-10, 32], hand: 'guard', layer: 'top' },
    farArm: { to: [24, 18], hand: 'guard', layer: 'over' },
  });
  if (f === 0) return set();
  if (f === 1) {
    const q = blend(set(), skid(), 0.5);
    q.nearArm.elbow = sum(q.nearArm.shoulder, -19, 11);
    q.nearArm.wrist = sum(q.nearArm.shoulder, -15, 30);
    q.nearArm.aim = 117;
    return q;
  }
  if (f < 5) return blend(skid(), floor(), (f - 2) / 3);
  if (f <= 7) return floor();
  return f < 9 ? blend(floor(), gather(), (f - 7) / 2) : blend(gather(), rise(), (f - 9) / 3);
}

/** Hold the palm beside the drop. A push directly away from the ball
 * can flip sides as it passes through the nominal wrist. Pick the side
 * halfway between the approach and the open hand at the end instead. */
function waitForBall(moveWrist: MoveWrist, arm: Arm, start: Arm, end: Arm, grip: P, approach: NonNullable<Weight['approach']>): void {
  const palm = (a: Arm) => {
    const size = a.hand === 'open' ? 10 : 5;
    const angle = a.aim * Math.PI / 180;
    return sum(a.wrist, Math.cos(angle) * size, Math.sin(angle) * size);
  };
  const [sx, sy] = palm(start), [ex, ey] = palm(end), [x, y] = palm(arm);
  const [firstX, firstY, bx, by] = approach;
  const from = Math.atan2(sy - firstY, sx - firstX);
  const to = Math.atan2(ey - grip[1], ex - grip[0]);
  let arc = Math.atan2(Math.sin(from - to), Math.cos(from - to));
  // The hand travels over a low bounce, never around it under the floor.
  const outside = (firstX - grip[0]) * Math.sign(ex - grip[0]) >= 15;
  if (end.hand === 'open' && (outside || firstY >= grip[1] - 40) &&
      Math.abs(arc) > Math.PI / 2 && Math.sin(to + arc / 2) > 0.15) arc -= 2 * Math.PI * Math.sign(arc);
  const travel = Math.hypot(bx - grip[0], by - grip[1]) / Math.max(48, Math.hypot(firstX - grip[0], firstY - grip[1]));
  const angle = to + arc * (0.45 + 0.1 * Math.min(1, travel));
  const dx = x - bx, dy = y - by;
  // Radius of the spread fingers, plus both outlines and half-pixel snapping.
  const room = BALL_R + (arm.hand === 'open' ? 16 : 13);
  // Favour the shoulder so the hand stays within arm's reach.
  const normal = Math.atan2(
    Math.sin(angle) + (dy + arm.shoulder[1] - arm.wrist[1]) / (4 * room),
    Math.cos(angle) + (dx + arm.shoulder[0] - arm.wrist[0]) / (4 * room),
  );
  const nx = Math.cos(normal), ny = Math.sin(normal);
  const along = nx * dx + ny * dy, across = nx * dy - ny * dx;
  // This parabola touches the clearance circle at its crown and stays
  // outside it. The wrist can ease past either side without snapping.
  const shift = room - across * across / (2 * room) - along;
  if (shift <= 0) return;
  if (end.hand !== 'open') {
    moveWrist(arm, nx * shift, ny * shift);
    return;
  }
  // The reaching hand can pass directly over the shoulder in projection.
  // Follow half its travel with the elbow, keeping the bend above both
  // joints. Leave more vertical room when they line up horizontally.
  arm.wrist = sum(arm.wrist, nx * shift, ny * shift);
  const [elbowX, elbowY] = sum(arm.elbow, nx * shift / 2, ny * shift / 2);
  const above = (p: P) => p[1] - 11 + Math.abs(p[0] - elbowX) * 0.6;
  arm.elbow = [elbowX, Math.min(elbowY, above(arm.shoulder), above(arm.wrist))];
}

/** On a long chase he extends over a planted palm. On a short pickup
 * he can keep both shoes under him. Only the catch closes the far hand. */
function loose(solve: Solve, blend: Blend, moveWrist: MoveWrist, f: number, dive: boolean, base: Pose, approach: Weight['approach']): Pose {
  const launch = () => solve({
    dip: 14, lean: dive ? 16 : 1, tilt: 8, head: 9, near: [-31, 9, 32], far: [21, 0, 0],
    nearArm: { to: [-26, 6], hand: 'open', aim: 154, bend: [-1, -1], layer: 'top' },
    farArm: { to: [20, 17], hand: 'open', aim: 37, bend: [1, -1], layer: 'top' },
  });
  const reach = (caught: boolean) => {
    const grip: [number, number] = dive ? (caught ? [-15, -6] : [-43, -15]) : (caught ? [13, -6] : [21, -38]);
    const q = solve({
      ...(dive
        ? { sat: 17, shift: -52, lean: 34, stretch: -24, tilt: 26, head: 29, nod: 6,
          near: [-42, 9, 33], far: [-32, 25, 40], ball: [68, 17] } as const
        : { sat: 24, shift: -9, lean: 18, stretch: -5, tilt: 9, head: 16,
          near: [-29, 6, 27], far: [25, 0, 0], ball: [12, 43] } as const),
      mouth: 'parted',
      nearArm: { to: dive ? [21, 24] : [-6, 32], hand: 'guard', aim: dive ? 7 : 104, layer: 'top' },
      farArm: { to: 'ball', grip,
        hand: caught ? 'palm' : 'open', aim: dive ? 10 : caught ? 150 : 121, bend: [0, -1], layer: 'top' },
    });
    if (dive) {
      q.near.knee = sum(q.hip, -27, 5);
      q.far.knee = sum(q.hip, -14, -5);
    }
    return q;
  };
  const tuck = () => solve({
    sat: 21, shift: -12, lean: 24, stretch: -8, tilt: 16, head: 15,
    near: [-36, 9, 35], far: [25, 0, 0], ball: [7, 24],
    nearArm: { to: 'ball', grip: [-17, 4], aim: -18, bend: [-1, 0.2], layer: 'top' },
    farArm: { to: 'ball', grip: [17, 2], aim: 168, bend: [1, 0.3], layer: 'top' },
  });
  const rise = () => solve({
    dip: 12, lean: 9, near: [-24, 0, 0], far: [26, 0, 0], ball: f > PICKUP.up ? [7, 22] : [-4, 23],
    nearArm: { to: 'ball', grip: [-17, 5], aim: -14, bend: [-1, 0.5], layer: 'top' },
    farArm: { to: 'ball', grip: [17, 1], aim: 172, layer: 'top' },
  });
  if (f < PICKUP.grip) {
    // Sweep the trailing arm under the chest on its way to the floor.
    // A straight blend across the elbow shortens the forearm to nothing.
    const start = launch(), end = reach(false);
    const q = blend(start, end, 0.5);
    q.nearArm.elbow = sum(q.nearArm.shoulder, -16, 12);
    q.nearArm.wrist = sum(q.nearArm.shoulder, -9, 31);
    q.nearArm.aim = 97;
    if (dive) q.farArm.elbow = sum(q.farArm.shoulder, 11, -17);
    const open = f < 2 ? blend(start, q, f / 2) : blend(q, end, (f - 2) / 2);
    // Reach around the far side of his face until the catch.
    open.farArm.layer = 'over';
    if (approach) {
      waitForBall(moveWrist, open.farArm, start.farArm, end.farArm, end.ball, approach);
      waitForBall(moveWrist, open.nearArm, start.nearArm, end.nearArm, end.ball, approach);
    }
    return open;
  }
  if (f < 7) return blend(reach(true), tuck(), (f - PICKUP.grip) / 2);
  if (f >= PICKUP.last) return base;
  // The palm crosses the shoulder on a quick outlet. Keep the elbow
  // wide through the rise and leave room for the forearm in profile.
  const up = rise();
  up.farArm.elbow = sum(up.farArm.shoulder, 18, 15);
  keepFold(up.farArm);
  return blend(tuck(), up, (f - 7) / 3);
}

/** Keep a bent elbow beside the ribs as a low grip crosses the body.
 * Leave the palm and the ball exactly where the play put them. */
export function cradleElbow(arm: Arm, side: number): void {
  const dx = (arm.wrist[0] - arm.shoulder[0]) * side;
  const dy = arm.wrist[1] - arm.shoulder[1];
  const out = Math.min(15, 12 + dx / 2);
  arm.elbow = sum(arm.shoulder, out * side, Math.max(14, dy + 11 - 0.6 * Math.abs(dx - out)));
}

/** When the body folds under a fixed grip, keep both segments at
 * least as long as the arm is wide. The wrist and shoulder stay put. */
export function keepFold(arm: Arm, width = 10): void {
  const { shoulder, elbow, wrist } = arm;
  const gap = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const upper = gap(shoulder, elbow), lower = gap(wrist, elbow);
  const short = Math.min(upper, lower);
  if (short >= width) return;
  const [pivot, other] = upper < lower ? [shoulder, wrist] : [wrist, shoulder];
  const scale = width / (short || 1);
  arm.elbow = short ? sum(pivot, (elbow[0] - pivot[0]) * scale, (elbow[1] - pivot[1]) * scale) : sum(pivot, -width, 0);
  if (gap(arm.elbow, other) >= width) return;
  // Both ends crowd the elbow. Open out from their midpoint.
  const dx = wrist[0] - shoulder[0], dy = wrist[1] - shoulder[1];
  const span = gap(shoulder, wrist);
  if (!span) return;
  const bend = dx * (elbow[1] - shoulder[1]) - dy * (elbow[0] - shoulder[0]);
  const out = Math.sign(bend || 1) * Math.sqrt(Math.max(0, width * width - span * span / 4)) / span;
  arm.elbow = sum(shoulder, dx / 2 - dy * out, dy / 2 + dx * out);
}

/** Shift the shoulders under fixed wrists. Bending the elbows half as
 * far as the shoulders keeps the forearms connected to the same grip. */
function brace(base: Pose, shift: number, down: number, lean: number): Pose {
  const leg = (l: Pose['near'], side: number) => ({
    ...l, hip: sum(l.hip, shift, down), knee: sum(l.knee, (shift + side * down) / 2, down / 2),
  });
  const arm = (a: Arm): Arm => ({
    ...a, shoulder: sum(a.shoulder, shift + lean, down), elbow: sum(a.elbow, (shift + lean) / 2, down / 2),
  });
  return {
    ...base, hip: sum(base.hip, shift, down), neck: sum(base.neck, shift + lean, down),
    near: leg(base.near, -1), far: leg(base.far, 1), nearArm: arm(base.nearArm), farArm: arm(base.farArm),
    tilt: lean, headAngle: lean, mouth: 'parted',
  };
}

function impact(solve: Solve, view: View, drive: boolean, beat: number, wide: number): Pose {
  const load = beat === 0 ? 1 : beat === 1 ? 0.7 : 0.25;
  if (drive) return solve({
    dip: 10 + load * 12, lean: 4 + 16 * load, tilt: 14 * load, head: 9 * load,
    near: [-32 - wide, 7 * load, 30 * load], far: [26 + wide, 0, 0],
    nearArm: { to: [view === 'side' ? 16 : 7, 16], hand: 'guard', aim: -39, bend: [-1, 1], layer: 'top' },
    farArm: { to: [17, 17], hand: 'guard', aim: -109, layer: 'over' }, mouth: 'parted',
  });
  return solve({
    square: true, dip: 17 + 7 * load, lean: 9 - 13 * load, tilt: -8 * load, head: -5 * load,
    near: [-30 - wide, 0, 0], far: [28 + wide, 0, 0],
    nearArm: { to: [view === 'side' ? 23 : -6, 2 - 10 * load], hand: 'open', aim: -64, bend: [-1, 1], layer: 'top' },
    farArm: { to: [19, -13 * load], hand: 'open', aim: -74, bend: [1, 1], layer: 'over' },
  });
}

export function weightPose(a: ChibiLook, p: HooperPicture, base: Pose, solve: Solve, blend: Blend, moveWrist: MoveWrist): Pose {
  const { move, beat } = p.weight!;
  const wide = a.build === 'stocky' ? 5 : a.build === 'lean' ? -2 : 0;
  switch (move) {
    case 'charge': return charge(solve, blend, beat);
    case 'dive':
    case 'scoop': return loose(solve, blend, moveWrist, beat, move === 'dive', base, p.weight!.approach);
    case 'shoulder': return impact(solve, p.view, true, beat, wide);
    case 'resist':
    case 'give': {
      const q = impact(solve, p.view, false, beat, wide);
      if (p.slide && p.moving) {
        // Preserve the lead and following steps while sinking into the post.
        const drop = (q.hip[1] - base.hip[1]) / 2;
        q.near = { ...base.near, hip: q.near.hip, knee: sum(base.near.knee, 0, drop) };
        q.far = { ...base.far, hip: q.far.hip, knee: sum(base.far.knee, 0, drop) };
      }
      return q;
    }
    case 'post': {
      const push = beat === 1 ? 9 : beat === 0 ? 4 : 0;
      const q = brace(base, -5 - push, 7 + push / 2, 5 + push / 2);
      // The hand away from the bounce screens the defender at the ribs.
      const arm = q.nearArm.hand === 'palm' ? q.farArm : q.nearArm;
      const sign = arm === q.farArm ? 1 : -1;
      cradleElbow(arm === q.farArm ? q.nearArm : q.farArm, -sign);
      arm.elbow = sum(arm.shoulder, 14 * sign, 14);
      arm.wrist = sum(arm.shoulder, 2 * sign, 5);
      arm.hand = 'guard';
      arm.aim = sign < 0 ? -21 : -148;
      return q;
    }
    case 'collect': {
      // Keep the planted shoes of the tuck. Sink the hips and spread
      // the hands round the low ball before closing and standing up.
      const grip = p.ball ? 17 : 24;
      const hand = p.ball ? 'palm' : 'open';
      const low = solve({
        sat: 25, lean: 14, stretch: -6, tilt: 5, head: 14,
        near: [-26, 0, 0], far: [27, 0, 0],
        ball: [p.view === 'side' ? -10 : -14, 39],
        nearArm: { to: 'ball', grip: [-grip, 1], hand, aim: -12, layer: 'top', bend: [-1, 0] },
        farArm: { to: 'ball', grip: [grip, 1], hand, aim: -168, layer: 'top', bend: [1, 0] },
      });
      const q = beat ? blend(low, base, beat / 4) : low;
      keepFold(q.nearArm);
      return q;
    }
    case 'board': return brace(base, -4, beat === 1 ? 10 : 5, 7);
    case 'brace': return brace(base, -5, beat === 2 ? 11 : 5, beat === 0 ? 5 : -9);
    case 'finish': {
      if (beat < 2) {
        const q = brace(base, 5, 4, beat === 0 ? -14 : -9);
        keepFold(q.nearArm);
        // A reverse can tuck both hands against the chest before contact.
        if (p.tuck) keepFold(q.farArm);
        q.near.ankle = sum(q.near.ankle, 11, -9);
        q.far.ankle = sum(q.far.ankle, -12, -6);
        return q;
      }
      // The first shoe lands under the hips. Sweep the other out to
      // catch the sideways momentum before straightening up.
      const plant = beat === 3;
      return solve({
        dip: plant ? 24 : beat === 2 ? 3 : 14, lean: plant ? -11 : 5,
        tilt: plant ? -11 : -4, head: plant ? -9 : 1,
        near: [beat === 2 ? -16 : -28 - wide, beat === 2 ? 5 : 0, beat === 2 ? 20 : 0],
        far: [beat === 4 ? 30 + wide : 24, beat === 2 ? 23 : plant ? 10 : 0, plant ? -19 : 0],
        nearArm: { to: [-31, plant ? 7 : -8], hand: 'open', aim: 159, layer: 'top' },
        farArm: { to: [29, plant ? -15 : 6], hand: 'open', aim: -36, layer: 'over' },
      });
    }
  }
}

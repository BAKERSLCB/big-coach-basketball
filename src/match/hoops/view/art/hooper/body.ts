// src/match/hoops/view/art/hooper/body.ts — puts a basketball player together. The same
// order of work as the rugby match's drawCarry (labs/art/chibi/carry.ts): limbs, kit and
// head painted at four texels to a match pixel, one ink outline round the lot, then one
// reduction to the 88-pixel art's scale. The head, forearms, ramps, outline and
// reduction are the rugby players' own; the kit is kit.ts and the pose is poses.ts.
import { buildKit, type Kit } from '../../../../../art/match/kit';
import { grasp } from '../../../../../labs/art/chibi/ball';
import { reflected, tiltedFace } from '../../../../../labs/art/chibi/carry';
import { head } from '../../../../../labs/art/chibi/head';
import { ink, palette, tools, PixelBuffer, type Colour, type P, type Ramp } from '../../../../../labs/art/chibi/ink';
import type { ChibiLook } from '../../../../../labs/art/chibi/identity';
import { callingHand, distant, fist, forearm, pointingHand, turn } from '../../../../../labs/art/chibi/limbs';
import { reduce } from '../../../../../labs/art/chibi/scale';
import type { Side } from '../../../court';
import { KIT_BASE, type SideColours } from '../look';
import { BALL_R, bareArm, basketball, hoopsLeg, printNumber, seat, singlet } from './kit';
import { headView, mirroredGlance } from './signal';
import { holding, rimStroke, type HooperPicture } from './picture';
import { CENTRE, FLOOR, HEIGHT, hooperPose, WIDTH, type Arm, type Pose } from './poses';

/** A painted frame, in the 88-pixel art's pixels: half a match pixel each. */
export const FRAME_W = WIDTH / 2;
export const FRAME_H = HEIGHT / 2;
/** The point under him on the floor. The frame is symmetrical about it, so turning him doesn't move him. */
export const ORIGIN_X = CENTRE / 2;
export const ORIGIN_Y = FLOOR / 2;

export interface Strip {
  side: Side;
  kit: Kit;
  piping: number;
}
/** Each side's kit as the chibi palette wants it: the singlet, its trim, matching shorts, white socks. */
export function stripFor(side: Side, k: SideColours = KIT_BASE[side]): Strip {
  const base = buildKit(k.jersey, k.trim, 'plain');
  const shorts = buildKit(k.shorts, k.trim, 'plain');
  return { side, kit: { ...base, shorts: k.shorts, shortsShade: shorts.jerseyShade, sock: 0xf4f1f8, sockHoop: k.trim }, piping: k.trim };
}

export interface Hooper {
  look: ChibiLook;
  number: number;
  strip: Strip;
}

/** Points on a frame, in its pixels from the floor point (x along the screen, y up is negative). */
export interface Anchors {
  /** The middle of the ball while he has it, or where his hands would take it. */
  ball: { x: number; y: number };
  nearHand: { x: number; y: number };
  farHand: { x: number; y: number };
  /** The middle of the chest. */
  chest: { x: number; y: number };
  /** The top of his head, for anything floating over him. */
  crown: { x: number; y: number };
}

// A loose guard with the fingers together, seen edge-on across the jersey.
function guardHand(b: PixelBuffer, arm: Arm, c: Colour): void {
  const { f, g, l } = tools(b, 0, 0, turn(arm.wrist, arm.aim));
  const s = c.skin;
  g(s[2], s[0], -3, -3, 1, -5, 7, -6, 12, -3, 13, 1, 10, 5, 5, 5, 2, 7, -2, 4);
  f(s[3], -2, -2, 2, -4, 7, -5, 11, -2, 10, 1, 5, 2, 1, 4, -2, 2);
  f(s[0], 6, 0, 12, 1, 11, 3, 6, 2);
  f(s[1], -2, 3, 4, 3, 6, 0, 7, 4, 2, 6);
  l(s[4], 3, -3, 7, -3);
}

// A distinct upright thumb over curled fingers, mirrored at the wrist.
function thumbsUp(b: PixelBuffer, arm: Arm, c: Colour): void {
  const sign = arm.aim === 0 ? 1 : -1;
  const { g, f, l } = tools(b, ...arm.wrist, (x, y) => [sign * x, y]);
  const s = c.skin;
  g(s[2], s[0], -3, -4, 0, -9, 1, -18, 4, -20, 7, -17, 7, -9, 14, -8, 16, -5, 14, 4, 10, 7, 3, 7, -3, 3);
  f(s[3], -1, -5, 2, -10, 2, -17, 4, -18, 6, -15, 5, -7, 12, -7, 14, -4, 12, 1, 4, -1);
  l(s[4], 3, -16, 3, -11);
  l(s[1], 9, -3, 14, -3);
  l(s[1], 8, 1, 13, 1);
  l(s[0], 1, 4, 6, 5, 12, 4);
}

// Both brushes overlap the elbow. With a fully extended arm the
// overlap alone can draw a spike as long as the player's fingers.
function elbowCap(elbow: P, toward: P): P {
  return [elbow[0] + (toward[0] - elbow[0]) / 8, elbow[1] + (toward[1] - elbow[1]) / 8];
}

function lowerArm(b: PixelBuffer, arm: Arm, c: Colour, a: ChibiLook, cradled?: Pose, elbow = arm.elbow): void {
  forearm(b, elbow, arm.wrist, c, a);
  if (cradled) basketball(b, cradled.ball, cradled.spin);
  // A fist and an open hand are drawn pointing up, the gripping hand pointing right.
  if (arm.hand === 'fist') fist(b, arm.wrist, arm.aim + 90, c);
  else if (arm.hand === 'thumb') thumbsUp(b, arm, c);
  else if (arm.hand === 'point') pointingHand(b, arm.wrist, arm.aim + 90, c);
  else if (arm.hand === 'guard') guardHand(b, arm, c);
  else if (arm.hand === 'open') callingHand(b, arm.wrist, arm.aim + 90, c);
  else grasp(b, arm.wrist, c, arm.aim);
}
function wholeArm(b: PixelBuffer, arm: Arm, c: Colour, a: ChibiLook, cradled?: Pose): void {
  bareArm(b, arm.shoulder, arm.elbow, c, a);
  lowerArm(b, arm, c, a, cradled);
}

// A steal or a turn can centre the grip behind the singlet. Save the ball and
// fingers together before painting the body, then soften just the overlap.
function behindShirt(out: PixelBuffer, at: P, turning = false): () => void {
  const r = BALL_R + 2;
  const x = Math.round(at[0]) - r, y = Math.round(at[1]) - r;
  const grip = new PixelBuffer(r * 2, r * 2);
  grip.blit(out, -x, -y);
  return () => {
    for (let j = 0; j < grip.h; j++) for (let i = 0; i < grip.w; i++) {
      const d = Math.hypot(i + 0.5 - r, j + 0.5 - r);
      if (d >= r) continue;
      const { color, alpha } = grip.get(i, j);
      // The number sits across the upper half. Let it show through there
      // while the lower half of the ball stays clear below the lettering.
      // During a dunk the ball crosses his hair as well. Protect
      // the middle of the grip while still feathering its edge.
      const belowNumber = turning ? 1 : Math.max(0.25, 2 * (j + 0.5) / BALL_R - 1);
      if (alpha) out.set(x + i, y + j, color, Math.min(1, belowNumber, (r - d) / 3));
    }
  };
}

/** The head's corner relative to the collar in each view, as the rugby players mount it. */
const GAZE = { front: -26, side: -23, back: -28 } as const;

export interface PaintOptions {
  /** A pose solved for an object off the court, such as a trophy. */
  pose?: Pose;
  blink?: boolean;
  /** Reuse of a head painted before (frames.ts keeps them). */
  face?: PixelBuffer;
}

/** The head for a look, turned and wearing an expression, before it is mounted. */
export function hooperHead(h: Hooper, p: HooperPicture, pose: Pose, blink = false): PixelBuffer {
  return head(h.look, colours(h), headView(p), pose.hairSway, blink, false, pose.mouth, pose.brows);
}
/** The deepest skin has its own warm ramp, as the other four do in the rugby palette. */
const DEEP: Ramp = [0x2a1620, 0x4a2422, 0x6f3b28, 0x935636, 0xc48350];
function colours(h: Hooper): Colour {
  const c = palette(h.look, h.strip.kit, h.strip.piping, h.strip.kit.shorts);
  return h.look.skin === 0x6d4334 ? { ...c, skin: DEEP } : c;
}

export function paintHooper(h: Hooper, p: HooperPicture, { blink = false, face, pose = hooperPose(h.look, p) }: PaintOptions = {}): PixelBuffer {
  const a = h.look;
  const c = colours(h);
  const dim = distant(c);
  const out = new PixelBuffer(WIDTH, HEIGHT);
  const back = p.view === 'back';
  const { hip, neck } = pose;
  const ball = holding(p);
  // Through strip contact and the scoop the outside hand takes the ball.
  // Give that arm the nearer paint layer until both hands close on it.
  const scoop = ball && p.anim === 'steal' && p.swipe === 'strip' && p.frame < 2;
  const nearArm: Arm = scoop ? { ...pose.farArm, layer: back ? pose.farArm.layer : 'top' } : pose.nearArm;
  const farArm: Arm = scoop ? { ...pose.nearArm, layer: back ? 'behind' : 'over' } : pose.farArm;
  // From behind, a ball held in front of him is on the far side of his body.
  const ballBehind = ball && back && nearArm.layer !== 'top' && farArm.layer !== 'top' && nearArm.layer !== 'over';
  const turning = ball && back && !!(p.grip || p.tuck);
  // Winding up a dunk can fold the near elbow right across the ball. Cradle it
  // on the forearm in that pose, with just the fingers crossing the leather.
  const folds = nearArm.layer !== 'behind' && Math.hypot(nearArm.elbow[0] - pose.ball[0], nearArm.elbow[1] - pose.ball[1]) < BALL_R;
  const cradled = scoop || (ball && nearArm.hand === 'palm' && (turning || folds)) ? pose : undefined;
  if (farArm.layer === 'behind') wholeArm(out, farArm, dim, a);
  // Over the far arm even so: past his side it is the ball that has to be seen.
  if (ballBehind && !cradled) basketball(out, pose.ball, pose.spin);
  if (nearArm.layer === 'behind') wholeArm(out, nearArm, c, a, cradled);
  // During a turn the grip passes behind his head, including when
  // the near arm is over the shirt. Save it after that arm is drawn.
  let showGrip = ballBehind && (p.anim === 'steal' || turning) ? behindShirt(out, pose.ball, turning) : undefined;
  hoopsLeg(out, pose.far, dim, a, false);
  seat(out, hip, c, a);
  hoopsLeg(out, pose.near, c, a, true);
  singlet(out, hip, neck, c, a, p.view, pose.twist, pose.tilt);
  const down = p.view === 'back' ? 0.46 : 0.52;
  const across = p.view === 'back' ? 0 : p.view === 'side' ? 3 : 2;
  printNumber(out, h.number, [neck[0] + (hip[0] - neck[0]) * down + across, neck[1] + (hip[1] - neck[1]) * down], c.top, c.trim, p.left, pose.tilt);
  if (ball && !cradled && nearArm.layer === 'over') basketball(out, pose.ball, pose.spin);
  if (farArm.layer === 'over') wholeArm(out, farArm, c, a);
  if (nearArm.layer === 'over') {
    wholeArm(out, nearArm, c, a, cradled);
    if (turning) showGrip = behindShirt(out, pose.ball, true);
  }
  if (farArm.layer === 'top') bareArm(out, farArm.shoulder, farArm.elbow, c, a);
  // On a high release the near elbow passes the ear. Painting the biceps
  // behind the face leaves a detached forearm on top of the hair.
  const rim = !back && (p.anim === 'dunkHang' || rimStroke(p.anim, p.frame) !== undefined);
  const raised = nearArm.layer === 'top' && (p.anim === 'jumpShot' || p.anim === 'layup' || rim)
    && nearArm.elbow[1] < neck[1] - 24;
  if (nearArm.layer === 'top' && !raised) bareArm(out, nearArm.shoulder, nearArm.elbow, c, a);

  const straight = face ?? hooperHead(h, p, pose, blink);
  const gaze = GAZE[headView(p)];
  const reverse = mirroredGlance(p.view, p.signal);
  const top: P = [neck[0] + (reverse ? -60 - gaze : gaze), neck[1] - 54 + pose.headLift];
  if (pose.headAngle || reverse) tiltedFace(out, straight, [top[0] + 30, top[1] + 32], reverse, pose.headAngle);
  else out.blit(straight, 2 * Math.round(top[0] / 2), 2 * Math.round(top[1] / 2));

  showGrip?.();
  if (raised) {
    const elbow = rim ? elbowCap(nearArm.elbow, nearArm.shoulder) : nearArm.elbow;
    bareArm(out, nearArm.shoulder, elbow, c, a);
  }
  if (ball && !ballBehind && !cradled && nearArm.layer !== 'over') basketball(out, pose.ball, pose.spin);
  if (farArm.layer === 'top') lowerArm(out, farArm, c, a);
  if (nearArm.layer === 'top') {
    const elbow = raised && rim ? elbowCap(nearArm.elbow, nearArm.wrist) : nearArm.elbow;
    lowerArm(out, nearArm, c, a, cradled, elbow);
  }
  out.outline(ink);
  const sprite = reduce(out, 2);
  return p.left ? reflected(sprite) : sprite;
}

/** Where the ball, hands, chest and crown are in a frame. Cheap: nothing is painted. */
export function hooperAnchors(a: ChibiLook, p: HooperPicture): Anchors {
  const q = hooperPose(a, p);
  const at = ([x, y]: P): { x: number; y: number } => ({ x: ((p.left ? -1 : 1) * (x - CENTRE)) / 2, y: (y - FLOOR) / 2 });
  return {
    ball: at(q.ball), nearHand: at(q.nearArm.wrist), farHand: at(q.farArm.wrist),
    chest: at([(q.neck[0] + q.hip[0]) / 2, q.neck[1] + 18]), crown: at([q.neck[0] + 4, q.neck[1] - 48]),
  };
}

/** The loose ball's own cell, the same drawing the hands hold. */
export const BALL_CELL = 2 * Math.ceil((BALL_R + 4) / 2);
export const BALL_TURNS = 12;
/** One strip of the ball turning, BALL_TURNS cells of BALL_CELL square. */
export function paintBasketball(): PixelBuffer {
  const strip = new PixelBuffer(BALL_CELL * BALL_TURNS, BALL_CELL);
  for (let i = 0; i < BALL_TURNS; i++) {
    const b = new PixelBuffer(2 * BALL_CELL, 2 * BALL_CELL);
    basketball(b, [BALL_CELL, BALL_CELL], (i / BALL_TURNS) * Math.PI);
    strip.blit(reduce(b, 2), i * BALL_CELL, 0);
  }
  return strip;
}

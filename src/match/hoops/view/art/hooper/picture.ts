// src/match/hoops/view/art/hooper/picture.ts — what one drawn frame of a basketball
// player shows: his action, the frame of it, which way he is turned, whether his feet
// are moving and whether the ball is in his hands. The scene chooses it (anim.ts), the
// store keys on it and the pose is built from it.
import type { PlayerResponse } from '../../../../../art/playerResponse';
import type { Swat } from './swat';

export type Challenge = 'chase' | 'rim' | 'close';
export type ScreenAnim = 'brace' | 'roll' | 'protect' | 'trail' | 'drop' | 'switch' | 'hedge';
export type HoopsAnim = ScreenAnim | 'idle' | 'defend' | 'run' | 'dribble' | 'hold' | 'pass' | 'jumpShot' | 'layup' | 'dunk' | 'rebound' | 'contest' | 'steal' | 'celebrate'
  | 'receive' | 'jumpBall'
  // The show (view/show/): dunks in the air, on the ring after, going up for a lob, what it does to the man underneath, and strutting.
  | 'dunkOne' | 'dunkTwo' | 'dunkMill' | 'dunkLegs' | 'dunkBack' | 'dunkHang' | 'lob' | 'cower' | 'floored' | 'swagger' | 'nod'
  // Tired legs, standing and running; along the lane for a free throw; and on the bench.
  | 'spent' | 'trudge' | 'lane' | 'seat';

const SCREEN_ACTIONS = new Set<HoopsAnim>(['brace', 'roll', 'protect', 'trail', 'drop', 'switch', 'hedge']);
export const screenAction = (anim: HoopsAnim): anim is ScreenAnim => SCREEN_ACTIONS.has(anim);

/** Is he dunking: on his way up with it, throwing it down or hanging off the ring? */
export const dunking = (anim: HoopsAnim): boolean => anim.startsWith('dunk');

/** Toward the camera (three-quarter), in profile, and away from it (three-quarter). */
export type View = 'front' | 'side' | 'back';
export const VIEWS: readonly View[] = ['front', 'side', 'back'];

/** One shuffle in drawing texels, before the body is mirrored. Zero travel is a set stance. */
export interface Slide {
  readonly dx: number;
  readonly dy: number;
  readonly tired: boolean;
}

/** A short, optional gesture over an ordinary stride or planted stance. */
export interface Signal {
  kind: 'call' | 'cut' | 'warn' | 'credit' | 'debut';
  beat: number;
  /** Arm towards the other player, before mirroring. */
  near: boolean;
  gaze: View;
  /** Pointing angle, rounded to the nearest 15 degrees. */
  pitch?: number;
}

export type Flair = 'breaker' | 'bite' | 'spinMove' | 'stepBack' | 'floater' | 'scoop';

/** The first frame after both centres have shown the same reach. */
export const TIP_TOUCH = 8;

/** Pickup poses. An interrupted gather can play the half frames between these. */
export const PICKUP = { grip: 5, up: 10, last: 12 } as const;

export interface Weight {
  move: 'post' | 'shoulder' | 'resist' | 'charge' | 'finish' | 'brace' | 'board' | 'collect' | 'give' | 'dive' | 'scoop';
  beat: number;
  /** Approach lane and current ball centre, in unmirrored drawing texels. */
  approach?: readonly [number, number, number, number];
}

export interface HooperPicture {
  /** Square the shoulders over the hips while turning through the camera axis. */
  pivot?: boolean | undefined;
  /** A variation on a live drive, the guard's recovery or a shot. */
  flair?: Flair | undefined;
  /** Halfway to the next key as the shot rises past the face. */
  rising?: boolean | undefined;
  /** In drawing texels relative to the current floor point, before mirroring. */
  plant?: { x: number; y: number } | undefined;
  /** The guard reaches for the fake on this side of his own body. */
  biteLeft?: boolean | undefined;
  /** A pressure or floor pose over the current action. */
  weight?: Weight | undefined;
  signal?: Signal | undefined;
  response?: PlayerResponse | undefined;
  /** The shooter sights the rim on the first bounce at the free-throw line. */
  atLine?: boolean;
  /** Plant, turn and first strides of a recovery following a real blow-by. */
  recovery?: number | undefined;
  anim: HoopsAnim;
  frame: number;
  /** As the shoulders turn through front or back, bring the grip in through the middle. */
  tuck?: number | undefined;
  /** Discrete step from a gather or previous grip into a shot or dunk. */
  grip?: { from: HoopsAnim; frame: number; step: number } | undefined;
  view: View;
  /** Drawn facing left: mirrored, with the number lettered to read forwards. */
  left: boolean;
  /** Running legs under a dribble, sliding feet under a defensive stance. */
  moving: boolean;
  /** The ball is in his hands: painted between them, never on top of the fingers. */
  ball: boolean;
  /** A defender chasing down a runner, guarding the rim or closing out a shooter. */
  challenge?: Challenge | undefined;
  /** Turn and bend of the blocking arm. Only a real block has one. */
  swat?: Swat | undefined;
  /** A single brief reaction on the way back to the bench. */
  exit?: 'breath' | 'glance' | 'appeal' | 'drop' | undefined;
  /** Quarters of the way into the appeal or the slump. */
  exitStep?: number | undefined;
  /** Eyes shut for a moment. */
  blink?: boolean;
  /** Side of the previous grip on screen. A quick shot draws it halfway in before rising. */
  entry?: -1 | -0.5 | 0 | 0.5 | 1 | undefined;
  /** Which hand takes the bounce and how he draws it in before a pass or shot. */
  handle?: 'off' | 'cross' | 'reverse' | 'shield' | 'push' | 'scoop' | 'centre' | undefined;
  /** A live defender guarding the ball. Box-outs keep their own stance. */
  slide?: Slide | undefined;
  /** A defender holding inside position, then turning for the miss. */
  seal?: 'set' | 'brace' | 'turn' | undefined;
  /** Low strip, open-hand deflection or two-hand take. */
  swipe?: 'strip' | 'tip' | 'pick' | undefined;
  /** Strip or tip contact from the feet in drawing texels, before mirroring. */
  contact?: { x: number; up: number } | undefined;
}

/**
 * Frames in each action. Loops wrap; the rest play through once and hold their last.
 * The run and the dribble take the rugby stride's twelve beats: a dribble bounces once
 * in the twelve, so the hand, the ball and the feet keep time.
 */
export const FRAMES: Readonly<Record<HoopsAnim, number>> = {
  brace: 8, roll: 8, protect: 8, trail: 8, drop: 8, switch: 8, hedge: 8,
  idle: 4, defend: 8, run: 12, dribble: 12, hold: 4, pass: 6, jumpShot: 8, layup: 8, dunk: 9, rebound: 7, contest: 6, steal: 6, celebrate: 8,
  dunkOne: 5, dunkTwo: 5, dunkMill: 9, dunkLegs: 8, dunkBack: 5, dunkHang: 8, lob: 4, cower: 2, floored: 4, swagger: 8, nod: 3,
  receive: 7, jumpBall: 15,
  spent: 4, trudge: 12, lane: 4, seat: 4,
};
export const LOOPS: ReadonlySet<HoopsAnim> = new Set([...SCREEN_ACTIONS, 'idle', 'defend', 'run', 'dribble', 'hold', 'celebrate', 'cower', 'spent', 'trudge']);

/** When the near arm swings forward over the head. A reverse or a
 * through-the-legs finish uses a different grip. */
export function rimStroke(anim: HoopsAnim, at: number): 'lift' | 'strike' | 'through' | undefined {
  if (!dunking(anim)) return undefined;
  // A fractional or held frame shares the same pose and cache entry.
  const frame = reel(anim, at);
  if ((anim === 'dunk' && frame === 6) || (anim === 'dunkHang' && frame === 0)) return 'through';
  if (anim !== 'dunkOne' && anim !== 'dunkTwo' && anim !== 'dunkMill') return undefined;
  const last = FRAMES[anim] - 1;
  if (frame === last - 1) return 'lift';
  return frame === last ? 'strike' : undefined;
}

/** The first frame with the ball gone from the hands (none: he keeps it, or never has it). */
export const RELEASED: Readonly<Partial<Record<HoopsAnim, number>>> = { pass: 3, jumpShot: 5, layup: 5, dunk: 6 };
/** First frame with the ball in hand at a catch or rebound. */
export const GATHERED: Readonly<Partial<Record<HoopsAnim, number>>> = { rebound: 3, lob: 2, receive: 3 };

/** A frame number on the action's own reel. */
export function reel(anim: HoopsAnim, frame: number): number {
  const n = FRAMES[anim];
  const f = Math.floor(frame);
  return LOOPS.has(anim) ? ((f % n) + n) % n : Math.max(0, Math.min(n - 1, f));
}

/** The actions that never have the ball in them. */
const EMPTY: ReadonlySet<HoopsAnim> = new Set(['brace', 'roll', 'trail', 'drop', 'switch', 'hedge', 'idle', 'defend', 'run', 'contest', 'celebrate', 'dunkHang', 'cower', 'floored', 'swagger', 'nod', 'spent', 'trudge', 'lane', 'seat', 'jumpBall']);

/** Is the ball drawn in his hands in this frame? */
export function holding(p: HooperPicture): boolean {
  if (p.anim === 'steal') return p.ball && (p.swipe === 'pick' || p.swipe === 'strip');
  if (!p.ball || EMPTY.has(p.anim)) return false;
  const f = reel(p.anim, p.frame);
  return f < (RELEASED[p.anim] ?? Infinity) && f >= (GATHERED[p.anim] ?? 0);
}

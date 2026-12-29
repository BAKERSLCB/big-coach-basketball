// src/match/hoops/view/anim.ts — what each body on the court is doing, read from the
// snapshot: the pure animation-state selector behind the art. Given a player, the tick
// on screen and the moments just gone (the last make, steal, rebound…), it picks his
// animation, its frame and how high he is off the floor; the ball's bounce, the way he
// faces, the crowd's mood and the net's frame come from here too. Nothing here draws,
// and nothing allocates when handed an `out`, so the scene calls it every frame.
//
// It only reads the match: same snapshot and history, same picture, after a seek too.
import { contactLine, contactWeight } from './contactWeight';
import { TICK_S } from '../../core/engine';
import { attackDir, depthFrom, hoopOf, zoneOf, type Dir, type Side } from '../court';
import { HOOPS } from '../knobs';
import type { HoopsBall, HoopsEvent, HoopsSnapshot, ShotChallenge } from '../snapshot';
import { FRAMES, GATHERED, PICKUP, RELEASED, TIP_TOUCH, screenAction, type HooperPicture, type ScreenAnim, type HoopsAnim, type View } from './art/hooper/picture';
import type { Mood } from './art/crowd';
import { NET, type NetFrame } from './art/hoop';
import { afterwards, dunkGrip, flopped, inFlight, ringBend, FINISH, SHOW, yawAt, type Show } from './show/choreo';
import { rimFinish, STYLES, styleOf, type DunkCast, type DunkStyle } from './show/styles';

/** The view's timings and heights (seconds, m/s, metres). They move the picture only, never the match. */
export const ANIM = {
  /** Faster than this, m/s, a body runs. */
  runSpeed: 1.1,
  /** Once moving, he stops at this share of the speed that starts him. */
  settle: 0.6,
  /** A stride (two steps) covers this far, so a planted foot stays put; a run never cycles slower than `minCycles` a second. */
  strideM: 2.7,
  minCycles: 0.9,
  /** With legs under this he stands with his hands on his knees and trudges when he runs. */
  tired: 60,
  /** Dribbles a second standing. On the move there is one to a stride, and never fewer than this. */
  dribbleRate: 1.7,
  /** A defender facing the ball slides up to this fast, a slide every `slideM`; above it he turns and runs. */
  slideFrom: 0.4,
  slideTo: 2.4,
  /** Keep the current stride near slideTo, unless he has already burst away or braked hard. */
  slideMargin: 0.3,
  travelMargin: 0.8,
  slideM: 1.5,
  /** Close to the on-ball defender he shortens his stride. Stay low for the first steps off the pick. */
  braceM: 2.5,
  screenStrideM: 1.95,
  screenTurn: 0.35,
  screenRead: 0.65,
  /** A lead step and a catch-up step in open play. A box-out keeps the longer cycle above. */
  shuffleM: 0.6,
  /** Frames a second of the loops: breathing, hands working in a stance, celebrating. */
  breathe: 2.6,
  stance: 7,
  party: 9,
  /** How long the scorer (and the passer who set it up) celebrates, the stealer lunges, a rebounder comes down with it. */
  celebrate: 1,
  lobPasser: 1.6,
  setback: 0.75,
  steal: 0.5,
  reboundCatch: 0.2,
  /** A rebounder this near where a miss comes down goes up for it, if he is there by `reboundBy` of its fall, and takes it at `reboundTake`. */
  reboundM: 2.2,
  reboundBy: 0.25,
  reboundTake: 0.45,
  /** At most this far from the man behind, within a 60° cone facing the basket. */
  sealM: 1.25,
  sealCos: 0.5,
  /** Seconds to sit back on a shot and to hold after the miss before opening to the ball. */
  sealSet: 0.25,
  sealHold: 0.15,
  /** The passer draws the ball in for this long (or this share of a short pass) before it leaves his hands, then follows through. */
  passWind: 0.1,
  passWindShare: 0.25,
  passRelease: 0.3,
  /** Maximum time for the target and reach, then time to bring the catch into the chest. */
  reach: 0.25,
  cushion: 0.15,
  /** Seconds from a missed dunk to the first plant, and back into live play. */
  rimLand: 0.15,
  rimReady: 0.25,
  /** The nearest defender this close to a shooter goes up at him. */
  contestM: 2.2,
  /** A shooter's gather: crouched, then rising for the last `rise` of it. */
  gather: 0.35,
  /** He slows by this much as he gathers, m/s each second: where he will let go says whether it is a layup. */
  gatherBrake: 13,
  rise: 0.2,
  /** Jump heights, metres, and how long each takes to come down. */
  jumpShot: 0.55,
  layup: 0.7,
  rebound: 0.75,
  contest: 0.4,
  hop: 0.22,
  fall: 0.45,
  /** A blocked shot: how long until the hand gets to it, how long the shooter takes to come down, and how high the blocker goes for a shot and for a lob, metres. */
  blockHit: 0.12,
  blockDown: 0.45,
  block: 0.7,
  blockLob: 1.9,
  /** The most a body rises or falls in a second as shown, metres: no jump starts half way up. */
  riseRate: 6,
  /** The crowd stays up this long after a basket, and after a steal. */
  cheerMake: 2.2,
  cheerSteal: 1.4,
  /** The net's swish, and the rim's rattle on a miss. */
  swish: 0.6,
  rattle: 0.45,
} as const;

/** The latest of each kind of moment, up to the tick on screen. Ticks are -Infinity when there has been none lately. */
export interface Moments {
  screenTick: number;
  brokenTick: number;
  makeTick: number;
  makePlayer: number;
  makeSide: Side;
  makeAt?: HoopsEvent['at'];
  makeAssist: number;
  /** Roster identities protect an in-flight reaction when a slot changes hands. */
  scorerMan: number | undefined;
  passerMan: number | undefined;
  makePoints: number;
  /** The make was at the rim, and on a fast break. */
  makeRim: boolean;
  makeFast: boolean;
  /** What the sim says of it: a dunk or not (undefined: it doesn't), and the finish of a lob. */
  makeDunk: boolean | undefined;
  /** The finish includes a whistle and a trip to the line. */
  makeFouled?: boolean;
  makeOop: boolean;
  /** The clock had run out by the time it was down: the quarter ended on it. */
  makeHorn: boolean;
  /** The dunk the last shot at the rim is, if it is one (view/show/styles.ts). */
  style: DunkStyle;
  /** The last pass, if it was a lob: when it was thrown, and to whom. */
  lobTick: number;
  lobTo: number;
  /** Original shooter, including his roster identity on a rejection. */
  setback?: HoopsEvent | undefined;
  missTick: number;
  missSide: Side;
  missHard?: boolean;
  /** Keep the recorded shooter and release spot for a seek into the landing. */
  rimMiss?: HoopsEvent | undefined;
  /** A break can redirect the ball while the shooter is still coming down. */
  rimMissBreak?: number | undefined;
  /** The last dunk that came off the ring, and whose. */
  flopTick: number;
  flopPlayer: number;
  stealTick: number;
  stealPlayer: number;
  /** Victim of an on-ball strip, or -1 on a pass. */
  strippedFrom: number;
  stealSide: Side;
  reboundTick: number;
  reboundPlayer: number;
  /** The last block: who got it, whose shot it was, where from, and whether that was the finish of a lob. */
  blockTick: number;
  blockPlayer: number;
  blockOn: number;
  blockRim: boolean;
  blockOop: boolean;
}

export function emptyMoments(): Moments {
  return { screenTick: -Infinity, brokenTick: -Infinity, makeTick: -Infinity, makePlayer: -1, scorerMan: undefined, passerMan: undefined, makeSide: 'home', makeAssist: -1, makePoints: 0, makeRim: false, makeFast: false, makeDunk: undefined, makeOop: false, makeHorn: false, style: 'tomahawk', lobTick: -Infinity, lobTo: -1, missTick: -Infinity, missSide: 'home', flopTick: -Infinity, flopPlayer: -1, stealTick: -Infinity, stealPlayer: -1, strippedFrom: -1, stealSide: 'home', reboundTick: -Infinity, reboundPlayer: -1, blockTick: -Infinity, blockPlayer: -1, blockOn: -1, blockRim: false, blockOop: false };
}

/** How far back the moments look, ticks. */
const LOOK_BACK = Math.ceil(4 / TICK_S);

/** Fill `out` from the event history: the newest make, miss, steal, rebound and block at or before `upTo`. */
export function readMoments(history: readonly HoopsEvent[], upTo: number, out: Moments, men?: HoopsSnapshot['men'], cast?: DunkCast): Moments {
  out.screenTick = out.brokenTick = -Infinity;
  out.makeTick = out.missTick = out.flopTick = out.stealTick = out.reboundTick = out.blockTick = -Infinity;
  out.makePlayer = out.makeAssist = out.flopPlayer = out.stealPlayer = out.strippedFrom = out.reboundPlayer = out.blockPlayer = out.blockOn = -1;
  out.scorerMan = out.passerMan = undefined;
  out.makePoints = 0;
  out.makeRim = out.makeFast = out.makeOop = out.makeHorn = out.blockRim = out.blockOop = false;
  out.makeFouled = false;
  out.makeDunk = undefined;
  out.makeAt = undefined;
  out.setback = undefined;
  out.missHard = false;
  out.rimMiss = undefined;
  out.rimMissBreak = undefined;
  out.lobTick = -Infinity;
  out.lobTo = -1;
  let need = 9;
  let shot = false;
  let pass = false;
  let horn = NaN;
  for (let k = history.length - 1; k >= 0 && need > 0; k--) {
    const e = history[k]!;
    if (e.tick > upTo) continue;
    if (e.tick < upTo - LOOK_BACK) break;
    if (e.kind === 'quarter-end') horn = e.tick;
    if (e.kind === 'screen' && out.screenTick === -Infinity) {
      out.screenTick = e.tick;
      need--;
    } else if (e.kind === 'play' && (e.detail === 'lost' || e.detail === 'covered' || e.detail === 'late') && out.brokenTick === -Infinity) {
      out.brokenTick = e.tick;
      need--;
    } else if (e.kind === 'make' && out.makeTick === -Infinity) {
      out.makeTick = e.tick;
      out.makePlayer = e.player ?? -1;
      out.scorerMan = e.man;
      out.passerMan = e.assistMan;
      out.makeSide = e.side;
      out.makeAt = e.at;
      out.makeAssist = e.assist ?? -1;
      out.makePoints = e.points ?? 2;
      out.makeRim = e.zone === 'rim';
      out.makeFast = e.fast === true;
      out.makeDunk = men && e.man !== undefined ? rimFinish(e, men) : e.dunk;
      out.makeFouled = e.fouled === true;
      out.makeOop = e.oop === true;
      out.makeHorn = e.tick === horn;
      need--;
    } else if (e.kind === 'miss' && out.missTick === -Infinity) {
      out.setback ??= e;
      out.missTick = e.tick;
      out.missSide = e.side;
      out.missHard = hardMiss(e, men);
      if (!e.flop) {
        out.rimMiss = e;
        if (horn >= e.tick && (horn - e.tick) * TICK_S < ANIM.rimReady && out.reboundTick < e.tick) out.rimMissBreak = horn;
      }
      if (e.flop) {
        out.flopTick = e.tick;
        out.flopPlayer = e.player ?? -1;
      }
      need--;
    } else if (e.kind === 'steal' && out.stealTick === -Infinity) {
      out.stealTick = e.tick;
      out.stealPlayer = e.player ?? -1;
      out.stealSide = e.side;
      const loss = history[k - 1];
      if (loss?.kind === 'turnover' && loss.tick === e.tick && loss.detail === 'stripped') out.strippedFrom = loss.player ?? -1;
      need--;
    } else if (e.kind === 'rebound' && out.reboundTick === -Infinity) {
      out.reboundTick = e.tick;
      out.reboundPlayer = e.player ?? -1;
      need--;
    } else if (e.kind === 'block' && out.blockTick === -Infinity) {
      out.blockTick = e.tick;
      out.blockPlayer = e.player ?? -1;
      out.blockOn = e.to ?? -1;
      // The shot is the event before it.
      const on = history[k - 1];
      if (on?.kind === 'shot' && on.tick === e.tick && on.player === e.to) out.setback ??= on;
      out.blockRim = on?.kind === 'shot' && on.zone === 'rim';
      out.blockOop = on?.kind === 'shot' && on.oop === true;
      need--;
    } else if (e.kind === 'shot' && !shot && e.zone === 'rim') {
      shot = true;
      out.style = styleOf(history, k, men, cast);
      need--;
    } else if (e.kind === 'pass' && !pass) {
      pass = true;
      if (e.lob) {
        out.lobTick = e.tick;
        out.lobTo = e.to ?? -1;
      }
      need--;
    }
  }
  return out;
}

export interface AnimPick {
  response?: HooperPicture['response'];
  weight?: HooperPicture['weight'];
  /** A missed attempt comes down from the same grip without starting a show. */
  landing?: HoopsEvent | undefined;
  /** Only the actual passer still on court gets a nod. */
  nodTo?: number | undefined;
  recovery?: number | undefined;
  challenge?: ShotChallenge['kind'] | undefined;
  anim: HoopsAnim;
  frame: number;
  /** Metres off the floor (a jump). */
  lift: number;
  /** Faces the hoop he attacks (true), the ball (false), or where he is going (null). */
  faceHoop: boolean | null;
  /** His feet are moving under a dribble or a stance. */
  moving: boolean;
  /** Only during ordinary defence: running in pursuit (true) or shuffling (false). */
  chasing?: boolean | undefined;
  /** The ball is his: drawn in his hands in the frames that hold it (`holding`). */
  ball: boolean;
  /** How far he has gone from where he stands to where his hands meet the ring, 0..1: a dunk. */
  toRim: number;
  /** In a dunk: how far down onto the ring he has come (0..1), sixths of a turn on his axis, degrees head over heels, and the way he is turned whatever he does. */
  slam: number;
  yaw: number;
  roll: number;
  view: View | null;
  /** He is the one to watch: where his show has got to. Null for everyone else. */
  show: Show | null;
  grip?: HooperPicture['grip'];
  blink: boolean;
  seal?: HooperPicture['seal'];
  swipe?: HooperPicture['swipe'];
}

export const newPick = (): AnimPick => ({ anim: 'idle', frame: 0, lift: 0, faceHoop: null, moving: false, ball: false, toRim: 0, slam: 0, yaw: 0, roll: 0, view: null, show: null, blink: false });

export interface AnimContext {
  /** The rebounder who got there early enough to jump, if any. */
  boarder?: number | undefined;
  /** The horn interrupts the miss or a late chaser must gather it on the floor. */
  lateRebound?: 'horn' | 'floor' | undefined;
  snap: HoopsSnapshot;
  /** The tick on screen, with its fraction. */
  time: number;
  moments: Moments;
  /** Last tick of the pass, loose ball or dribble at a takeaway or deflection. */
  approach?: HoopsSnapshot | undefined;
  /** The man a dunk in the air is over, settled as it took off (-1 for nobody); otherwise whoever is nearest contests. */
  under?: number | undefined;
}

/** Per player, kept by the scene between frames. */
export interface Motion {
  /** Metres a second. */
  speed: number;
  /** Before smoothing. Tired defenders can only rest their hands once travel actually stops. */
  travelSpeed?: number;
  /** Strides (or dribbles, or slides) so far: the fraction picks the frame. */
  cycle: number;
  /** Seconds he has been gathering a shot, or -1 when he isn't. */
  gather: number;
  /** The shot he is gathering will be at the rim: settled as the gather begins, so he doesn't change his mind. */
  atRim: boolean;
  /** He is going up for the miss coming down to him. Settled early in its fall: one who gets there late picks it up instead. */
  boarding: boolean;
  /** How high he is off the floor as shown, metres, on its way to his pick's. */
  lift: number;
  /** His feet were moving in the last picture: he keeps going until he is well under the pace that started him. */
  moving: boolean;
  /** His previous defensive stride. A cut or a special action breaks the sequence. */
  chasing?: boolean | undefined;
  /** The tick a dunk came down on top of him, or NaN. */
  floored?: number;
}

const set = (out: AnimPick, anim: HoopsAnim, frame: number, lift = 0, faceHoop: boolean | null = null): AnimPick => {
  out.anim = anim;
  out.frame = frame;
  out.lift = lift;
  out.faceHoop = faceHoop;
  return out;
};

/** Seconds from `tick` to the time on screen `t`. */
const since = (t: number, tick: number): number => (t - tick) * TICK_S;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const frac = (v: number): number => v - Math.floor(v);
/** Up and down over `s` seconds: 0 → 1 → 0. */
const arc = (t: number, s: number): number => Math.sin(Math.PI * clamp01(t / s));

const smooth = (v: number): number => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};
/** Frames `from`..`to` played over `u` = 0..1. */
const play = (u: number, from: number, to: number): number => Math.min(to, from + Math.floor(clamp01(u) * (to - from + 1)));

/** A looping action's frame for a point in its cycle. */
export const cycleFrame = (anim: HoopsAnim, cycle: number): number => Math.floor(frac(cycle) * FRAMES[anim]) % FRAMES[anim];

/** How fast a body's cycle turns, cycles a second, for its animation and speed. */
export function cycleRate(anim: HoopsAnim, speed: number): number {
  if (anim === 'dribble') return speed > ANIM.runSpeed ? Math.max(ANIM.dribbleRate, speed / ANIM.strideM) : ANIM.dribbleRate;
  if (anim === 'run' || anim === 'trudge') return Math.max(ANIM.minCycles, speed / ANIM.strideM);
  if (screenAction(anim)) return speed / (anim === 'roll' || anim === 'trail' ? ANIM.strideM : ANIM.screenStrideM);
  if (anim === 'defend') return speed / ANIM.slideM;
  return 0.9;
}

/** `lift` a frame of `dt` seconds later, on its way to `target`: a body rises and falls, it doesn't jump-cut. */
export function easeLift(lift: number, target: number, dt: number): number {
  const most = ANIM.riseRate * dt;
  return lift + Math.max(-most, Math.min(most, target - lift));
}

/** Whether a man starting his gather at `speed` will let go at the rim: he runs on as he slows. */
export function gathersAtRim(p: Pick<HoopsSnapshot['players'][number], 'at' | 'heading' | 'side'>, speed: number): boolean {
  const t = Math.min(ANIM.gather, speed / ANIM.gatherBrake);
  const on = speed * t - (ANIM.gatherBrake * t * t) / 2;
  return zoneOf({ x: p.at.x + p.heading.x * on, y: p.at.y + p.heading.y * on }, attackDir(p.side)) === 'rim';
}

/** The defender nearest a shooter (gathering or just released), if one is within `contestM`; else -1. */
export function contester(s: HoopsSnapshot): number {
  if (s.exhibition) return -1;
  // Explicit null is an open shot. Older snapshots and the standalone dunk
  // reel have no contest record and still use the distance check below.
  if (s.challenge !== undefined) return s.challenge?.defender ?? -1;
  const shooter = s.ball.kind === 'shot' ? s.ball.shooter : s.phase === 'shot' && s.ball.kind === 'held' ? s.ball.by : -1;
  if (shooter < 0) return -1;
  const sp = s.players[shooter]!;
  let best = -1;
  let bd: number = ANIM.contestM;
  for (const p of s.players) {
    if (p.side === sp.side) continue;
    const d = Math.hypot(p.at.x - sp.at.x, p.at.y - sp.at.y);
    if (d < bd) {
      bd = d;
      best = p.id;
    }
  }
  return best;
}

/** A big man or a player on a fast break can go up for a dunk. */
export function dunks(s: HoopsSnapshot, i: number, fast: boolean, man?: number): boolean {
  const p = man === undefined ? s.players[i] : s.men[man];
  return fast || p?.pos === 'C' || p?.pos === 'PF';
}

function dunkAttempt(s: HoopsSnapshot, i: number, shot: Pick<HoopsEvent, 'dunk' | 'oop' | 'fast' | 'man'>): boolean {
  return shot.dunk ?? (shot.oop === true || dunks(s, i, shot.fast === true, shot.man));
}

/** The attempt, before the result at the ring. Keep the ball in hand either way. */
export function isDunk(s: HoopsSnapshot): boolean {
  const b = s.ball;
  return b.kind === 'shot' && b.zone === 'rim' && dunkAttempt(s, b.shooter, b);
}

/** The lab reel scripts the defender's tumble. Proximity alone never earns one in a match. */
export function reelDunk(s: HoopsSnapshot): boolean {
  const b = s.ball;
  return !s.exhibition && s.challenge === undefined && b.kind === 'shot' && b.dunk === true && b.style !== undefined;
}

/** Every miss that leaves the ring has a carom, including a free throw. */
export function rimCarom(s: HoopsSnapshot, m: Moments): HoopsEvent | undefined {
  const miss = m.rimMiss;
  const b = s.ball;
  if (miss?.player === undefined || b.kind !== 'loose') return;
  if (s.phase === 'interval' || (s.phase === 'over' && s.tick === miss.tick)) {
    if (miss.man === undefined || b.t0 !== m.rimMissBreak) return;
  } else if (b.t0 !== miss.tick || (s.phase !== 'rebound' && s.phase !== 'free-throw' && s.phase !== 'over')) return;
  return miss;
}

/** A ball off the rim keeps its path even if the shooter has since come off. */
export function dunkCarom(s: HoopsSnapshot, m: Moments): HoopsEvent | undefined {
  const miss = rimCarom(s, m);
  return miss?.zone === 'rim' && miss.player !== undefined && dunkAttempt(s, miss.player, miss) ? miss : undefined;
}

/** Only the original shooter gets the landing. */
export function missedDunk(s: HoopsSnapshot, m: Moments): HoopsEvent | undefined {
  if (s.phase === 'over') return;
  const miss = dunkCarom(s, m);
  if (miss?.player === undefined) return;
  const p = s.players[miss.player];
  return p && (miss.man === undefined || p.man === miss.man) ? miss : undefined;
}

/** The last basket was a dunk. */
const wasDunk = (s: HoopsSnapshot, m: Moments): boolean => m.makeRim && m.makePlayer >= 0 && (m.makeDunk ?? (m.makeOop || dunks(s, m.makePlayer, m.makeFast)));

/** Seconds since the last dunk went in at the `dir` end, or -1. */
export function sinceDunk(s: HoopsSnapshot, m: Moments, time: number, dir: Dir): number {
  const sm = (time - m.makeTick) * TICK_S;
  return sm >= 0 && sm < SHOW.back && attackDir(m.makeSide) === dir && wasDunk(s, m) ? sm : -1;
}

/** The tip is the only non-setup pass during the first bring-up. */
export function openingTap(s: HoopsSnapshot): boolean {
  return s.possession === 1 && s.phase === 'bring-up' && s.ball.kind === 'pass' && !s.ball.setup;
}

/** The guard has secured the tap and has yet to take his first bounce. */
export function openingCatch(s: HoopsSnapshot): boolean {
  const b = s.ball;
  return b.kind === 'held' && !b.dribbling && s.possession === 1 && s.phase === 'bring-up' && s.players[b.by]!.job === 'receive';
}

/** How long a passer draws the ball in before it goes, ticks. */
export const passWind = (b: Extract<HoopsBall, { kind: 'pass' }>): number => Math.min(ANIM.passWind / TICK_S, b.ticks * ANIM.passWindShare);

/** How far a pass has gone as shown, 0..1: it leaves his hands after the wind and still arrives on time. */
export function passShown(b: Extract<HoopsBall, { kind: 'pass' }>, time: number): number {
  const w = passWind(b);
  return clamp01((time - b.t0 - w) / (b.ticks - w));
}

/** stepPass checks reach before moving bodies on the arrival tick. */
export function canPickOff(s: HoopsSnapshot): boolean {
  const b = s.ball;
  if (b.kind !== 'pass' || b.fate !== 'intercepted' || b.by === null) return false;
  const at = s.players[b.by]!.at;
  return Math.hypot(at.x - b.to.x, at.y - b.to.y) <= HOOPS.loose.reach;
}

/** How far a shot has gone as shown, 0..1. */
export function shotShown(s: HoopsSnapshot, time: number): number {
  const b = s.ball;
  if (b.kind !== 'shot') return 0;
  return clamp01((time - b.t0) / b.ticks);
}

/**
 * Pick player `i`'s animation. In order: full time, a dunk's finish, celebrating a
 * basket, shooting (gather, release, follow-through; a layup or a dunk at the rim),
 * contesting a shot, stealing, rebounding (and the tip), passing, with the ball
 * (dribbling or holding it), running, in a defensive stance, and standing. The frames
 * are the painter's own reels (art/hooper/picture.ts).
 */
export function pickAnim(i: number, motion: Motion, ctx: AnimContext, out: AnimPick): AnimPick {
  out.response = undefined;
  out.recovery = undefined;
  out.challenge = undefined;
  out.moving = false;
  out.chasing = undefined;
  out.swipe = undefined;
  out.landing = undefined;
  out.nodTo = undefined;
  out.grip = undefined;
  out.toRim = out.slam = out.yaw = out.roll = 0;
  out.view = null;
  out.seal = undefined;
  out.show = null;
  out.blink = Math.floor(ctx.time * TICK_S * 7 + i * 11.3) % 29 === 0;
  const b = ctx.snap.ball;
  out.ball = b.kind === 'held' && b.by === i;
  act(i, motion, ctx, out);
  out.weight = contactWeight(i, ctx, out);
  if (out.weight) out.response = undefined;
  else if (ctx.snap.phase === 'rebound' && b.kind === 'loose' && b.chaser !== i && !out.ball && !out.show && !out.landing) {
    const shot = ctx.moments.setback;
    const p = ctx.snap.players[i]!;
    const man = ctx.snap.men[p.man]!;
    // On the way back he has a moment for a gesture. Running to the
    // boards, only his face changes. End both on the actual recovery.
    if (shot && shot.tick === b.t0 && shot.player === i && shot.man === p.man && (p.job === 'get-back' || p.job === 'crash')
      && !man.hurt && !man.out && !ctx.snap.reel && !ctx.snap.exhibition && !ctx.snap.changes.some(c => c.player === i)) {
      const start = shot.tick + (shot.kind === 'shot' ? blockContact(ctx.snap, shot.tick) / TICK_S : 0);
      const age = since(ctx.time, start);
      if (age >= 0 && age < ANIM.setback) out.response = {
        kind: 'setback', beat: play(age / ANIM.setback, 0, FRAMES.celebrate - 1), tired: man.legs < ANIM.tired,
        faceOnly: p.job === 'crash' && (out.anim === 'run' || out.anim === 'trudge'),
      };
    }
  }
  if (out.weight?.move === 'dive' || out.weight?.move === 'scoop') return set(out, 'hold', 0, 0, out.weight.beat >= PICKUP.up);
  return out;
}

/** A free throw is being set up, shot or on its way: only then is the defence told to find its places and guard nobody. */
export function freeThrow(s: HoopsSnapshot): boolean {
  if (s.phase === 'free-throw') return true;
  if (s.phase !== 'shot') return false;
  return s.ball.kind === 'shot' ? s.ball.points === 1 : s.players.every((p) => p.side === s.offence || p.job === 'space');
}

/** Player `i` has a place along the key for a free throw (not the shooter, nor the men back past the arc). */
export function onLane(s: HoopsSnapshot, i: number): boolean {
  const p = s.players[i]!;
  const f = HOOPS.free;
  return p.job === 'space' && depthFrom(p.at, s.dir) < f.highDepth + 0.8 && Math.abs(Math.abs(p.at.y - HOOPS.court.width / 2) - f.laneAcross) < 0.8;
}

/** Player `i` is coming down from a shot that was blocked. */
export function beaten(s: HoopsSnapshot, m: Moments, i: number, time: number): boolean {
  const sb = since(time, m.blockTick);
  return i === m.blockOn && sb >= 0 && sb < ANIM.blockDown && s.phase === 'rebound' && s.ball.kind === 'loose';
}

/** Follow the four players on the ball screen. The call can precede the decision by just one tick.
 * The scene already knows the next tick's events, so use the snapshot on screen for the assignments. */
function atScreen(i: number, ctx: AnimContext): ScreenAnim | null {
  const { snap: s, moments: m, time } = ctx;
  const sc = s.screen;
  if (!sc || (s.play && s.play.id !== 'highscreen') || (m.brokenTick >= sc.start && m.brokenTick <= time)) return null;
  const b = s.ball;
  const big = s.players[sc.by]!;
  // On Up High the guard can throw the pass on the very tick the big man sets.
  if (b.kind === 'pass' && b.t0 === m.screenTick && b.passer === sc.user && i === sc.by && big.job === 'screen') return 'brace';
  if (b.kind !== 'held' || b.by !== sc.user) return null;
  if (!sc.choice) {
    if (i !== sc.by) return null;
    const d = s.players[sc.onBall]!;
    return Math.hypot(d.at.x - big.at.x, d.at.y - big.at.y) <= ANIM.braceM ? 'brace' : null;
  }
  const age = since(time, m.screenTick);
  if (m.screenTick < sc.start || age < 0 || age >= ANIM.screenRead) return null;
  if (i === sc.by) {
    if (big.job === 'screen') return 'brace';
    return big.job === 'cut' && age < ANIM.screenTurn ? 'roll' : null;
  }
  if (i === sc.user && !b.dribbling) return 'protect';
  if (sc.choice === 'switch' && (i === sc.onBall || i === sc.onBig)) return 'switch';
  if (i === sc.onBall && sc.choice === 'over') return 'trail';
  if (i === sc.onBall && sc.choice === 'under') return 'drop';
  if (i === sc.onBig && sc.choice === 'hedge' && s.players[i]!.job === 'help') return 'hedge';
  return null;
}

/** Only seal the assigned crasher, on the basket side. A block has no carom off the rim. */
function boxOut(i: number, ctx: AnimContext): AnimPick['seal'] {
  const { snap: s, time, moments } = ctx;
  const p = s.players[i]!;
  const b = s.ball;
  if (!p.boxOut || p.side === s.offence || s.exhibition || p.boxOut.speed > ANIM.slideTo) return;
  if (b.kind === 'shot' && s.phase === 'shot') {
    if (b.fouled || b.points === 1) return;
  } else if (b.kind === 'loose' && s.phase === 'rebound') {
    if (b.chaser === i || moments.blockTick === b.t0 || time - b.t0 >= b.ticks * ANIM.reboundTake) return;
  } else return;
  const mark = s.players[p.boxOut.mark];
  if (!mark || mark.side !== s.offence || (mark.job !== 'crash' && mark.job !== 'chase')) return;
  const dx = p.at.x - mark.at.x;
  const dy = p.at.y - mark.at.y;
  const gap = Math.hypot(dx, dy);
  if (!gap || gap > ANIM.sealM) return;
  const hoop = b.kind === 'shot' ? b.to : b.from;
  const hx = hoop.x - p.at.x;
  const hy = hoop.y - p.at.y;
  const range = Math.hypot(hx, hy);
  if (!range || range > HOOPS.zones.short || hx * dx + hy * dy < ANIM.sealCos * gap * range) return;
  const elapsed = since(time, b.t0);
  if (b.kind === 'shot') return elapsed < ANIM.sealSet ? 'set' : 'brace';
  return elapsed < ANIM.sealHold ? 'brace' : 'turn';
}

/** Seconds from a block event to the visible swat. Leave the last live tick
 * for the touch if the quarter would end before the usual reach. */
export function blockContact(s: HoopsSnapshot, release: number): number {
  if (!s.clock.running && s.clock.game > 0) return ANIM.blockHit;
  const remaining = Math.round(s.clock.game / TICK_S) + s.tick - release;
  return Math.min(ANIM.blockHit, Math.max(0, remaining - 1) * TICK_S);
}

// Time the jump against the release, including after a seek. Recognition and
// compression do not depend on whether the shot will be blocked or go in.
function challenge(out: AnimPick, c: ShotChallenge, time: number, lob: boolean, contact: number = ANIM.blockHit): AnimPick {
  out.challenge = c.kind;
  const age = since(time, c.release);
  const launch = lob ? 0.18 : 0.08;
  const startHeight = lob ? ANIM.jumpShot : ANIM.contest * 0.25;
  if (age < -launch) {
    const recognise = time - c.start < (c.release - c.start) * 0.35;
    return set(out, 'contest', recognise ? 0 : 1, 0, false);
  }
  if (age < 0) return set(out, 'contest', 2, startHeight * smooth(1 + age / launch), false);

  // A vertical contest keeps both arms up. A closeout brakes sooner, with less
  // lift at arm's length. Preserve the same contact beat on every actual block.
  const peak = c.blocked ? contact : c.kind === 'close' ? 0.09 : 0.14;
  const height = c.kind === 'close' ? ANIM.contest : ANIM.layup;
  const reach = c.blocked ? (lob ? SHOW.lob : ANIM.block) : height * (c.pressure === 'tight' ? 1 : 0.72);
  const land = lob ? 0.47 : c.kind === 'close' ? 0.38 : 0.43;
  const lift = age < peak
    ? startHeight + (reach - startHeight) * Math.sin(Math.PI * 0.5 * age / peak)
    : reach * Math.cos(Math.PI * 0.5 * clamp01((age - peak) / (land - peak)));
  const frame = age < Math.min(0.05, peak) ? 2 : age < peak + 0.09 ? 3 : age < land ? 4 : 5;
  return set(out, 'contest', frame, age >= land ? 0 : lift, false);
}

function act(i: number, motion: Motion, ctx: AnimContext, out: AnimPick): AnimPick {
  const s = ctx.snap;
  const p = s.players[i]!;
  const m = ctx.moments;
  const t = ctx.time;
  /** A loop on the clock, each man at his own point in it. */
  const beat = (anim: HoopsAnim, fps: number): number => Math.floor(t * TICK_S * fps + i * 2.7) % FRAMES[anim];
  const b = s.ball;
  /** Moving faster than `v`, or still going at a pace not far under it. */
  const faster = (v: number): boolean => motion.speed > (motion.moving ? v * ANIM.settle : v);

  // Stay open until the award, even if this is the final picture.
  if (ctx.lateRebound === 'floor' && b.kind === 'loose' && b.chaser === i && t >= b.t0 + b.ticks / 2
    // Let the blocked shooter and defender finish landing first.
    && (b.t0 !== m.blockTick || t >= b.t0 + b.ticks - 1)
    && Math.hypot(p.at.x - b.to.x, p.at.y - b.to.y) <= ANIM.reboundM) {
    return set(out, 'rebound', FRAMES.rebound - 1, 0, false);
  }

  const spent = s.men[p.man]!.legs < ANIM.tired;
  if (s.phase === 'over') {
    const won = s.score[p.side] > s.score[p.side === 'home' ? 'away' : 'home'];
    if (won) return set(out, 'celebrate', beat('celebrate', ANIM.party), 0);
    return set(out, spent ? 'spent' : 'idle', beat('idle', ANIM.breathe));
  }

  const sm = since(t, m.makeTick);
  const scored = i === m.makePlayer && (m.scorerMan === undefined || p.man === m.scorerMan);
  const assisted = i === m.makeAssist && (m.passerMan === undefined || p.man === m.passerMan);
  // An inbound can reach the scorer during his last stride back. Finish the
  // celebration before the contact frame and stay with the loose ball.
  const incoming = ctx.approach?.ball;
  const followTip = b.kind === 'loose' && s.phase === 'loose' && b.t0 === s.tick
    && incoming?.kind === 'pass' && incoming.fate === 'deflected' && incoming.by === i;
  const meetPass = b.kind === 'pass' && b.by === i && s.tick + 1 === b.t0 + b.ticks;
  const liveAgain = meetPass || followTip || (s.phase === 'loose' && b.kind === 'loose' && (b.chaser === i || s.tipper === i));
  const scripted = !!s.exhibition || s.reel;
  const afterScore = (s.phase === 'inbound' && b.kind !== 'pass') || s.phase === 'interval';
  const andOne = m.makeFouled && s.phase === 'free-throw' && b.kind === 'loose';
  const until = scripted ? SHOW.back : andOne ? SHOW.up : FINISH.back;
  if (sm >= 0 && sm < until && scored && !out.ball && !liveAgain && (scripted || afterScore || andOne) && wasDunk(s, m)) {
    const quick = !scripted && !andOne;
    const passer = s.players[m.makeAssist];
    const nod = quick && passer && passer.side === p.side && i !== m.makeAssist
      && (m.passerMan === undefined || m.passerMan === passer.man);
    out.show = { part: 'after', who: i, style: m.style, oop: m.makeOop, a: 1, s: sm, ...(quick ? { quick: true } : {}) };
    out.faceHoop = sm < (quick ? FINISH.up : SHOW.strut) ? true : null;
    out.lift = 0;
    afterwards(m.style, m.makeOop, sm, m.makeTick, motion.cycle, out, quick ? (nod ? 'nod' : 'run') : undefined);
    // The hand that finished it takes the ring. Keep the reverse on
    // its original side until the arms are overhead.
    // On a shooting foul he stays up longer, but takes the very
    // same grip before going to the line.
    const swing = (quick ? FINISH.hang : SHOW.hang) * 0.5;
    if (!scripted && sm < swing) {
      const from = STYLES[m.style].anim;
      const step = Math.round(6 * sm / swing);
      if (step < 6) out.grip = { from, frame: FRAMES[from] - 1, step };
      out.frame = step ? 1 : 0;
      out.yaw = yawAt(m.style, 1, m.makeOop) % 6;
    }
    if (andOne) out.toRim *= 1 - smooth((sm - SHOW.hang) / (SHOW.up - SHOW.hang));
    if (out.anim === 'nod') out.nodTo = m.makeAssist;
    return out;
  }
  const sf = since(t, m.flopTick);
  if (sf >= 0 && sf < SHOW.slunk && i === m.flopPlayer && !out.ball) {
    out.show = { part: 'flop', who: i, style: m.style, oop: false, a: 1, s: sf };
    out.faceHoop = true;
    flopped(sf, out);
    return out;
  }
  const drop = since(t, m.missTick);
  if (drop >= 0 && drop < ANIM.rimReady && m.rimMiss?.player === i && missedDunk(s, m)) {
    // Empty hands follow through, then bend the knees as the shoes plant.
    // A real rebound can take over as soon as he has his feet under him.
    if (!motion.boarding || drop < ANIM.rimLand) {
      out.landing = m.rimMiss;
      const u = clamp01(drop / ANIM.rimLand);
      out.slam = 1 - u * u;
      out.toRim = 1 - smooth(u);
      out.yaw = yawAt(m.style, 1, m.rimMiss.oop) % 6;
      if (drop < TICK_S) {
        const grip = STYLES[m.style].anim;
        return set(out, grip, FRAMES[grip] - 1, 0, true);
      }
      return set(out, 'dunk', FRAMES.dunk - (u < 1 ? 2 : 1), 0, true);
    }
  }
  if (s.exhibition && !out.ball) {
    // The rest are up on their toes for a dunk, and can't look at a bad one.
    if (s.exhibition.cheer === i || (sm > 0.1 + (i % 4) * 0.08 && sm < SHOW.strut && wasDunk(s, m) && i % 5 !== 1)) return set(out, 'celebrate', beat('celebrate', ANIM.party));
    if (sf > 0.1 && sf < 1 && i % 3 !== 1) return set(out, 'cower', beat('cower', ANIM.stance), 0, true);
  }
  const down = motion.floored === undefined ? NaN : since(t, motion.floored);
  if (motion.floored === m.makeTick && down >= 0 && down < SHOW.floored && !out.ball) {
    const f = down < 0.12 ? 0 : down > SHOW.floored - 0.16 ? 3 : 1 + (Math.floor(down * 5) % 2);
    return set(out, 'floored', f, f === 0 ? 0.25 : 0, true);
  }
  const lobPasser = assisted && m.makeOop;
  if (sm >= 0 && sm < (lobPasser ? ANIM.lobPasser : ANIM.celebrate) && afterScore && !s.exhibition && !out.ball
    && !liveAgain && (assisted || (scored && !wasDunk(s, m)))
    && p.job !== 'sub' && !s.changes.some(c => c.player === i) && !s.men[p.man]!.hurt && !s.men[p.man]!.out) {
    if (lobPasser) return set(out, 'swagger', 4 + (Math.floor(sm * SHOW.strutFps) % 2));
    if (s.reel) return set(out, 'celebrate', Math.floor(sm * ANIM.party + (scored ? 0 : 4)) % FRAMES.celebrate);
    const frame = play(sm / ANIM.celebrate, 0, FRAMES.celebrate - 1);
    out.response = { kind: scored ? 'score' : 'support', beat: frame, tired: spent };
    // As the guard turns to get back, let the gesture finish over his stride.
    if (sm >= 0.25 && faster(ANIM.runSpeed)) return set(out, spent ? 'trudge' : 'run', cycleFrame('run', motion.cycle));
    return set(out, 'celebrate', frame);
  }

  // A blocked shot: a hand gets to it on its way up, and he comes down without it.
  const sb = since(t, m.blockTick);
  if (sb >= 0 && s.phase === 'rebound' && b.kind === 'loose') {
    if (beaten(s, m, i, t)) {
      // Compare ticks directly. Converting a fractional tick back to
      // seconds can round 120 ms down and leave the ball in his grip.
      const contact = blockContact(s, m.blockTick);
      const hit = t >= m.blockTick + contact / TICK_S;
      const down = Math.cos((Math.PI / 2) * clamp01((sb - contact) / (ANIM.blockDown - contact)));
      out.ball = !hit;
      if (m.blockOop) {
        out.toRim = SHOW.lobOver * down;
        return hit ? set(out, 'layup', sb < 0.3 ? 5 : 6, SHOW.lob * down, true) : set(out, 'lob', 3, SHOW.lob, true);
      }
      // Keep rising from the actual gather. A defender can bump a big
      // man out of dunk range with the ball still behind his head.
      const rim = s.takeoff ? gathersAtRim(s.takeoff, s.takeoff.speed) : m.blockRim;
      const start = rim ? ANIM.layup * 0.5 : ANIM.jumpShot;
      const lift = Math.min((m.blockRim ? ANIM.layup : ANIM.jumpShot) * down, start + ANIM.riseRate * (sb + ANIM.blockHit - contact));
      if (!hit && sb < TICK_S && rim && dunks(s, i, false)) return set(out, 'dunk', sb < TICK_S / 2 ? 3 : 4, lift, true);
      const finish = m.blockRim ? 'layup' : 'jumpShot';
      return set(out, finish, hit ? (sb < 0.3 ? 5 : 6) : RELEASED[finish]! - 1, lift, true);
    }
    if (i === m.blockPlayer && s.challenge?.blocked && s.challenge.defender === i && sb < 0.55) {
      return challenge(out, s.challenge, t, m.blockOop, blockContact(s, m.blockTick));
    }
    if (i === m.blockPlayer && sb < 0.55) return set(out, 'contest', sb < 0.05 ? 2 : sb < 0.38 ? 3 : sb < 0.48 ? 4 : 5, (m.blockOop ? ANIM.blockLob : ANIM.block) * arc(sb, 0.55), false);
  }

  // The shooter: the gather with the ball, then the flight.
  // A previous lob can still be in the history when he shoots again.
  // Only the lob he is catching now takes both men up early.
  const lobbed = s.takeoff?.lob ?? (b.kind === 'held' && b.by === m.lobTo && since(t, m.lobTick) < 3 && s.players[b.by]!.job !== 'handle');
  if (s.phase === 'shot' && b.kind === 'held' && b.by === i) {
    if (lobbed) {
      // The catch tick survives a seek. Until release, use a neutral grip
      // instead of borrowing the previous dunker's finish.
      const age = s.caught ? since(t, s.caught.at) : motion.gather;
      const u = clamp01(age / ANIM.gather);
      out.show = { part: 'catch', who: i, style: 'tomahawk', oop: true, a: SHOW.lobCaught * u, s: -1 };
      out.toRim = SHOW.lobOver * smooth(u);
      return set(out, 'lob', u < 0.45 ? 2 : 3, SHOW.lob, true);
    }
    const g = clamp01((motion.gather < 0 ? 0 : motion.gather) / ANIM.gather);
    const rim = motion.atRim;
    const rising = clamp01((g * ANIM.gather - (ANIM.gather - ANIM.rise)) / ANIM.rise);
    // A big man gathers to go up strong.
    if (rim && dunks(s, i, false)) return set(out, 'dunk', play(g, 0, 2), ANIM.layup * 0.5 * rising, true);
    if (rim) return set(out, 'layup', play(g, 0, RELEASED.layup! - 1), ANIM.layup * 0.5 * rising, true);
    return set(out, 'jumpShot', play(g, 0, RELEASED.jumpShot! - 1), ANIM.jumpShot * Math.sin((Math.PI / 2) * rising), true);
  }
  if (b.kind === 'shot' && b.shooter === i) {
    const e = Math.max(0, since(t, b.t0));
    if (isDunk(s)) {
      const u = clamp01(e / (b.ticks * TICK_S));
      const oop = b.oop === true;
      const a = oop ? SHOW.lobCaught + (1 - SHOW.lobCaught) * u : u;
      out.ball = true;
      out.faceHoop = true;
      out.show = { part: 'air', who: i, style: m.style, oop, a, s: e - b.ticks * TICK_S };
      // A bump can carry a jumper into rim range after his feet leave
      // the floor. Keep the pose and lift he actually took off with.
      const jumper = s.takeoff && !gathersAtRim(s.takeoff, s.takeoff.speed);
      if (s.takeoff || oop) out.grip = dunkGrip(out.show, jumper ? 'jumpShot' : dunks(s, i, false) ? 'dunk' : 'layup');
      inFlight(m.style, a, jumper ? ANIM.jumpShot : ANIM.layup * 0.5, oop, out, !s.exhibition && !s.reel);
      return out;
    }
    if (b.zone === 'rim') {
      if (b.oop) {
        // A lob explicitly marked as a layup releases from above.
        out.toRim = SHOW.lobOver * (1 - smooth(e / 0.5));
        return set(out, 'layup', e < 0.15 ? 5 : e < 0.45 ? 6 : 7, SHOW.lob * Math.cos((Math.PI / 2) * clamp01(e / 0.5)), true);
      }
      // Up from half height at the release, the top just after, down by `fall`.
      const lift = e < 0.15 ? ANIM.layup * (0.5 + 0.5 * clamp01(e / 0.15)) : ANIM.layup * Math.cos((Math.PI / 2) * clamp01((e - 0.15) / ANIM.fall));
      return set(out, 'layup', e < 0.15 ? 5 : e < 0.45 ? 6 : 7, lift, true);
    }
    if (e < 0.6) return set(out, 'jumpShot', e < 0.14 ? 5 : e < 0.38 ? 6 : 7, ANIM.jumpShot * Math.cos((Math.PI / 2) * clamp01(e / 0.4)), true);
  }

  const pressure = s.challenge;
  if (pressure?.defender === i && !pressure.blocked && s.phase === 'shot' &&
      since(t, pressure.release) < (spent ? 0.6 : 0.55)) {
    const lob = b.kind === 'shot' ? !!b.oop : lobbed;
    return challenge(out, pressure, t, lob);
  }
  if (pressure === undefined && (ctx.under ?? contester(s)) === i) {
    // Loaded while the shooter gathers, up with the release.
    if (b.kind !== 'shot') return set(out, 'contest', 1, 0, false);
    const e = Math.max(0, since(t, b.t0));
    if (reelDunk(s)) {
      // He goes up, sees what is coming, and thinks better of it.
      const u = e / (b.ticks * TICK_S);
      if (u >= SHOW.beaten || b.oop) return set(out, 'cower', beat('cower', ANIM.stance), 0, false);
      return set(out, 'contest', u < 0.24 ? 3 : 4, ANIM.contest * arc(u, SHOW.beaten), false);
    }
    if (e < 0.6) return set(out, 'contest', e < 0.08 ? 2 : e < 0.38 ? 3 : e < 0.48 ? 4 : 5, ANIM.contest * arc(e, 0.46), false);
  }

  const st = since(t, m.stealTick);
  // A strip goes directly from hand to hand. Reach during the one interpolated
  // tick before the turnover, but leave the ball with its owner until that tick.
  if (i === m.stealPlayer && b.kind === 'held' && s.looseReach?.player !== i) {
    if (m.strippedFrom === b.by && s.tick + 1 === m.stealTick) {
      out.swipe = 'strip';
      return set(out, 'steal', 0, 0, false);
    }
    if (st >= 0 && st < ANIM.steal) {
      out.swipe = m.strippedFrom >= 0 ? 'strip' : 'pick';
      // Close the grip on the arrival tick, then turn with the ball tucked.
      // A recovery off the floor starts low, already partway into the pull.
      const floor = ctx.approach?.ball.kind === 'loose';
      const frame = !floor && st < TICK_S / 4 ? 0 : st < TICK_S / 2 ? 1 : play((st - TICK_S) / (ANIM.steal - TICK_S), 2, 5);
      return set(out, 'steal', frame, 0, st >= TICK_S);
    }
  }
  if (b.kind === 'pass' && b.by === i) {
    const u = (t - b.t0) / b.ticks;
    // Even a one-tick pass has a contact pose when stepped.
    if (meetPass || u >= 0.2) {
      if (canPickOff(s)) {
        out.swipe = 'pick';
        return set(out, 'steal', 0, 0, false);
      }
      out.swipe = 'tip';
      return set(out, 'steal', meetPass ? 2 : play((u - 0.2) / 0.8, 0, 2), 0, false);
    }
  }

  // Finish the tap on the first loose tick. A missed interception
  // drops untouched, so only a recorded deflection gets this follow-through.
  if (followTip) {
    out.swipe = 'tip';
    return set(out, 'steal', 2, 0, false);
  }
  // A tipped pass can be won back by either team. Follow the actual
  // chaser into the gather, hands still empty right up to the transfer.
  if (b.kind === 'loose' && s.phase === 'loose' && b.chaser === i && t >= b.t0 + b.ticks * 0.65 && Math.hypot(p.at.x - b.to.x, p.at.y - b.to.y) <= HOOPS.loose.reach) {
    return set(out, 'hold', 0, 0, false);
  }

  // The sim gives him the ball when it has come down; when he is under it he is seen to take it out of the air and bring it down.
  // It is his from then on, as it will be the sim's: only the buzzer can take a miss off its chaser.
  if (b.kind === 'loose' && b.chaser === i && s.phase === 'rebound' && motion.boarding) {
    const u = (t - b.t0) / b.ticks;
    const got = u >= ANIM.reboundTake;
    out.ball = got;
    const f = got ? play((u - ANIM.reboundTake) / (1 - ANIM.reboundTake), GATHERED.rebound!, 6) : play(u / ANIM.reboundTake, 0, GATHERED.rebound! - 1);
    // Plant after a missed dunk before springing back up for the rebound.
    const start = m.rimMiss?.player === i && dunkCarom(s, m) ? Math.round(ANIM.rimLand / TICK_S) / b.ticks : 0.15;
    return set(out, 'rebound', f, ANIM.rebound * arc(u - start, 2 * (ANIM.reboundTake - start)), false);
  }
  const sr = since(t, m.reboundTick);
  // A quick outlet, whistle or another action takes over as soon as he lets go.
  if (out.ball && sr >= 0 && sr < ANIM.reboundCatch && i === m.reboundPlayer) return set(out, 'rebound', FRAMES.rebound - 1, 0, false);
  // Both centres reach on the same clock. Do not consult the next snapshot,
  // even when the runner already has the tip-off event. Only the passer
  // completes the reach. The other jumper comes down with his hand short.
  if (p.slot === 4 && b.kind === 'toss') {
    const u = clamp01((t - b.t0) / b.ticks);
    return set(out, 'jumpBall', play((u - 0.4) / 0.6, 0, TIP_TOUCH - 1), ANIM.rebound * arc(u - 2 / 3, 2 / 3), true);
  }
  const tap = b.kind === 'pass' && openingTap(s) ? clamp01((t - b.t0) / b.ticks) : -1;
  if (p.slot === 4 && b.kind === 'pass' && tap >= 0) {
    const frame = b.passer === i ? play(tap, TIP_TOUCH, FRAMES.jumpBall - 1) : TIP_TOUCH - 1 - play(tap, 0, TIP_TOUCH - 1);
    // Let the knees take the weight over the last part of the pass.
    const down = clamp01(tap / 0.9);
    return set(out, 'jumpBall', frame, ANIM.rebound * (1 - down * down * (3 - 2 * down)), true);
  }
  if (p.slot === 0 && (tap >= 0.5 || openingCatch(s))) {
    // Keep the receiving guard turned up court through the catch. Looking
    // back at the pass would flip his shoulders twice in two ticks.
    if (p.side === s.offence) return set(out, 'hold', 0, 0, true);
    // The other guard is turning to run back. A full-width shuffle here
    // puts his open palm straight through a pass he never touched.
    return set(out, 'run', cycleFrame('run', motion.cycle), 0, null);
  }

  if (b.kind === 'pass' && b.passer === i) {
    const w = passWind(b);
    const e = t - b.t0;
    if (e < w) {
      out.ball = true;
      return set(out, 'pass', play(e / w, 1, RELEASED.pass! - 1), 0, null);
    }
    const after = ((e - w) * TICK_S) / ANIM.passRelease;
    if (after < 1) return set(out, 'pass', play(after, RELEASED.pass!, 5), 0, null);
  }
  if (b.kind === 'pass' && b.lob && b.receiver === i && b.fate === 'complete') {
    const u = clamp01((t - b.t0) / b.ticks);
    if (u > SHOW.lobFrom) {
      // Off the floor to meet it, up there when it comes.
      const w = (u - SHOW.lobFrom) / (1 - SHOW.lobFrom);
      out.show = { part: 'lob', who: i, style: 'tomahawk', oop: true, a: w, s: -1 };
      return set(out, 'lob', w < 0.45 ? 0 : 1, SHOW.lob * (1 - (1 - w) ** 2.2), true);
    }
  }
  if (b.kind === 'pass' && b.receiver === i) {
    if (b.setup && !b.lob) {
      // Reach even if the pass will be tipped. Only a real change of possession closes the hands.
      const reach = Math.min(ANIM.reach / TICK_S, b.ticks - passWind(b));
      const left = b.t0 + b.ticks - t;
      if (left <= reach) return set(out, 'receive', play(1 - left / reach, 0, GATHERED.receive! - 1), 0, false);
    } else if ((t - b.t0) / b.ticks > 0.65) {
      // An inbound goes straight to the up-court grip (onceHeld). The
      // receiver can run past the ball just before it arrives.
      return set(out, 'hold', beat('hold', ANIM.breathe), 0, s.phase === 'inbound');
    }
  }
  if (b.kind === 'held' && b.by === i && !b.dribbling && s.caught) {
    const age = since(t, s.caught.at);
    if (age >= 0 && age < ANIM.cushion) {
      // Stay on the incoming line while the hands give. The next action
      // owns the turn, which may be a return pass away from the rim.
      const frame = age < TICK_S / 4 ? GATHERED.receive! : age < TICK_S / 2 ? 4 : age < 2 * TICK_S ? 5 : 6;
      return set(out, 'receive', frame, 0, false);
    }
  }

  // At the line, finish the return pass and settle out of the stride before
  // putting the hands on the hips. A short step can still be part of the run.
  if (freeThrow(s) && !out.ball && onLane(s, i)) {
    if (motion.speed > (motion.moving ? ANIM.slideFrom : ANIM.runSpeed)) {
      return set(out, spent ? 'trudge' : 'run', cycleFrame('run', motion.cycle), 0, null);
    }
    return set(out, 'lane', b.kind === 'shot' ? 3 : s.phase === 'shot' ? 2 : Math.floor(t * TICK_S * 1.6 + i * 0.7) % 2, 0, null);
  }

  if (s.screen) {
    const action = atScreen(i, ctx);
    if (action) {
      // A slowing runner must still step through the brace, including on a seek.
      out.moving = (s.screen.by === i ? s.screen.speed : motion.speed) > ANIM.slideFrom;
      return set(out, action, out.moving ? cycleFrame(action, motion.cycle) : beat(action, ANIM.stance), 0, action === 'protect' || action === 'roll');
    }
  }
  if (b.kind === 'held' && b.by === i) {
    const setting = s.phase === 'half-court' && p.job === 'handle' && !s.caught;
    if (!b.dribbling) {
      // Keep the running shoulder through a quick gather on the break.
      out.moving = setting && motion.moving && (motion.travelSpeed ?? motion.speed) > ANIM.slideTo;
      return set(out, 'hold', beat('hold', ANIM.breathe), 0, out.moving ? null : true);
    }
    out.moving = s.phase !== 'free-throw' && faster(ANIM.runSpeed);
    return set(out, 'dribble', cycleFrame('dribble', motion.cycle), 0, out.moving ? null : true);
  }

  if (p.job === 'box-out') {
    out.seal = boxOut(i, ctx);
    if (out.seal) {
      // Time the short shuffle from the match clock so a seek sees the same feet.
      out.moving = p.boxOut!.speed > ANIM.slideFrom;
      return set(out, 'defend', out.moving ? cycleFrame('defend', t * TICK_S + i * 0.29) : 0, 0, false);
    }
  }

  const live = !s.exhibition && (s.phase === 'half-court' || s.phase === 'shot' || s.phase === 'bring-up' || s.phase === 'fast-break');
  const guarding = (live && p.side !== s.offence && !freeThrow(s)) || p.job === 'box-out';
  // Wrong-footed, plant, then open up into pursuit. End immediately on a pass,
  // gather or new assignment. A tired defender takes longer to turn, never to travel.
  const r = s.recovery;
  if (r?.defender === i && guarding && p.job === 'guard' && s.phase === 'half-court' && b.kind === 'held') {
    const step = Math.floor(since(t, r.start) / (spent ? 0.1 : 0.075));
    if (step >= 0 && step < 3) {
      out.recovery = step;
      out.moving = r.speed > ANIM.slideFrom;
      // His feet still carry him the wrong way as the driver crosses.
      // Follow his heading through the plant, even when shoulder to shoulder.
      return set(out, 'defend', step, 0, null);
    }
    // His existing stride can still be running while he brakes through
    // the turn. Don't drop the shoulder recovery for that one stride.
    if (step >= 3 && step < 6 && (r.speed > ANIM.runSpeed || motion.speed > ANIM.slideTo)) {
      out.recovery = step;
      return set(out, spent ? 'trudge' : 'run', cycleFrame('run', motion.cycle));
    }
  }
  // Keep the turn on time but let the stride finish. A brief change
  // of pace mid-shuffle shouldn't throw both arms down and back up.
  const running = motion.speed > ANIM.slideTo;
  const face = guarding && !running ? false : null;
  const travel = motion.travelSpeed ?? motion.speed;
  if (guarding) {
    // A burst or a hard stop only confirms a change in the same direction.
    // His smoothed speed can still be catching up after he cuts back.
    const committed = running ? travel >= ANIM.slideTo + ANIM.travelMargin : travel <= ANIM.slideTo - ANIM.travelMargin;
    const close = s.pressureMark !== i && !committed && Math.abs(motion.speed - ANIM.slideTo) < ANIM.slideMargin;
    out.chasing = close ? motion.chasing ?? running : running;
  }
  if (guarding ? out.chasing : faster(ANIM.runSpeed)) return set(out, spent ? 'trudge' : 'run', cycleFrame('run', motion.cycle), 0, face);
  if (guarding) {
    const tiredGuard = spent && p.job !== 'box-out';
    if (tiredGuard && !travel) return set(out, 'spent', beat('spent', ANIM.breathe), 0, false);
    out.moving = tiredGuard || faster(ANIM.slideFrom);
    return set(out, 'defend', out.moving ? cycleFrame('defend', motion.cycle) : beat('defend', ANIM.stance), 0, face);
  }
  return set(out, spent ? 'spent' : 'idle', beat('idle', ANIM.breathe), 0, null);
}

/** Which way a body faces on screen: toward the camera, away from it, or across it, and to the left or the right. */
export interface Facing {
  view: View;
  left: boolean;
}

/**
 * The rugby match's bands (match/view/screenFacing.ts): across the screen within about 17°
 * of level is side-on, and within about 12° of straight up or down left and right are not
 * told apart. A body already side-on stays so a little longer (`sideOut`), so it doesn't flicker.
 */
const FACE = { leftRight: 0.2, sideIn: 0.27, sideOut: 0.34 } as const;

/**
 * Face a screen direction (dx, dy), as headingToScreen gives it: up the screen is the
 * back view, down it the front, level the side. In the bands between, he keeps his last facing.
 */
export function faceToward(dx: number, dy: number, out: Facing): Facing {
  const n = Math.hypot(dx, dy);
  if (n < 1e-6) return out;
  const ux = dx / n;
  const uy = dy / n;
  if (Math.abs(ux) > FACE.leftRight) out.left = ux < 0;
  if (Math.abs(uy) < (out.view === 'side' ? FACE.sideOut : FACE.sideIn)) out.view = 'side';
  else out.view = uy < 0 ? 'back' : 'front';
  return out;
}

/** The point a body looks at, for its pick: the hoop it attacks, the ball, or nothing (its own heading). */
export function lookAt(s: HoopsSnapshot, i: number, pick: AnimPick, out: { x: number; y: number }): boolean {
  const p = s.players[i]!;
  if (pick.show?.quick && pick.anim === 'run') {
    // Turn from the ring towards the position he has to take up.
    const rim = hoopOf(p.side);
    out.x = p.at.x - rim.x;
    out.y = p.at.y - rim.y;
    return true;
  }
  if (pick.nodTo !== undefined) {
    const target = s.players[pick.nodTo]!.at;
    const rim = hoopOf(p.side);
    out.x = target.x - rim.x;
    out.y = target.y - rim.y;
    return true;
  }
  if (pick.weight && contactLine(i, s, pick.weight, out)) return true;
  if (s.screen && (pick.anim === 'switch' || pick.anim === 'brace')) {
    const sc = s.screen;
    // On a switch the big still screens the original defender, now assigned to him.
    const screened = sc.choice === 'switch' ? sc.onBig : sc.onBall;
    const target = s.players[pick.anim === 'brace' ? screened : i === sc.onBall ? sc.user : sc.by]!;
    out.x = target.at.x - p.at.x;
    out.y = target.at.y - p.at.y;
    return true;
  }
  if (pick.seal && p.boxOut) {
    if (pick.seal === 'turn') {
      out.x = s.ballAt.x - p.at.x;
      out.y = s.ballAt.y - p.at.y;
      if (Math.hypot(out.x, out.y) > 0.5) return true;
    }
    const mark = s.players[p.boxOut.mark]!;
    out.x = p.at.x - mark.at.x;
    out.y = p.at.y - mark.at.y;
    return true;
  }
  if (pick.challenge && s.challenge) {
    // Hold the line to the shooter through the plant. The loose ball can already be behind him.
    out.x = s.challenge.dx;
    out.y = s.challenge.dy;
    return Math.hypot(out.x, out.y) > 0.01;
  }
  // A single bounce can interrupt the cushion. Keep the receiving shoulder
  // through it and the first settled grip, until a pass, shot or post takes over.
  const settling = pick.ball && s.phase === 'half-court' && s.caught &&
    ((pick.anim === 'dribble' && s.tick - s.caught.at < 2) ||
     (pick.anim === 'hold' && since(s.tick, s.caught.at) < ANIM.cushion + TICK_S));
  if (pick.anim === 'receive' || settling) {
    // Meet the flight. A passer running through the lane can cross behind
    // the receiver just as the ball arrives. His new position is irrelevant.
    const b = s.ball;
    out.x = b.kind === 'pass' ? b.from.x - b.to.x : s.caught!.dx;
    out.y = b.kind === 'pass' ? b.from.y - b.to.y : s.caught!.dy;
    return true;
  }
  // Square to the hoop in the last step to the line. The guided return
  // and the stationary bounce both use that same up-court grip.
  const toLine = s.phase === 'free-throw' && s.ball.kind === 'loose' && s.ball.chaser === i &&
    (pick.anim === 'run' || pick.anim === 'trudge' || pick.anim === 'idle') &&
    Math.abs(depthFrom(s.ball.to, s.dir) - HOOPS.free.shooterDepth) < HOOPS.free.arrive &&
    Math.hypot(p.at.x - s.ball.to.x, p.at.y - s.ball.to.y) < ANIM.strideM / 2;
  if (pick.faceHoop === true || toLine) {
    const h = hoopOf(p.side);
    const from = pick.landing?.at ?? (s.takeoff?.id === i ? s.takeoff.at : p.at);
    out.x = h.x - from.x;
    out.y = h.y - from.y;
    return true;
  }
  if (pick.swipe && s.ball.kind === 'pass') {
    const b = s.ball;
    if (pick.swipe === 'tip') {
      // Aim where the pass will be halfway through the last tick.
      // That point can be well to one side of the defender chasing it.
      const lead = 0.5 / (b.ticks - passWind(b));
      out.x = b.to.x + (b.from.x - b.to.x) * lead - p.at.x;
      out.y = b.to.y + (b.from.y - b.to.y) * lead - p.at.y;
    } else {
      out.x = b.from.x - b.to.x;
      out.y = b.from.y - b.to.y;
    }
    return true;
  }
  if (pick.swipe === 'strip' && s.ball.kind === 'held' && s.ball.by !== i) {
    // Face the man. His bounce can cross the body without turning it.
    const mark = s.players[s.ball.by]!;
    out.x = mark.at.x - p.at.x;
    out.y = mark.at.y - p.at.y;
    return true;
  }
  if (s.phase === 'loose' && p.side !== s.offence && s.ball.kind === 'loose' && s.ball.chaser === i && (pick.anim === 'hold' || pick.swipe === 'pick')) {
    out.x = s.ball.to.x - p.at.x;
    out.y = s.ball.to.y - p.at.y;
    if (Math.hypot(out.x, out.y) <= 0.5) {
      // His last stride can run past the ball at his feet. Meet a bounce
      // along its flight, or open up court if it dropped straight down.
      const from = s.ball.from.x === s.ball.to.x && s.ball.from.y === s.ball.to.y ? hoopOf(p.side) : s.ball.from;
      out.x = from.x - s.ball.to.x;
      out.y = from.y - s.ball.to.y;
    }
    return true;
  }
  if (pick.anim === 'pass' && s.ball.kind === 'pass') {
    // Throw along the flight even if the next cut takes him the other way.
    out.x = s.ball.to.x - s.ball.from.x;
    out.y = s.ball.to.y - s.ball.from.y;
    return true;
  }
  if (pick.anim === 'rebound' && s.ball.kind === 'loose') {
    // Face the incoming miss throughout the jump. Its simulated path continues
    // underneath him after the catch and can otherwise turn him in mid-air.
    out.x = s.ball.from.x - s.ball.to.x;
    out.y = s.ball.from.y - s.ball.to.y;
    return true;
  }
  if (pick.anim === 'rebound' && s.ball.kind === 'held' && s.reboundLine) {
    out.x = s.reboundLine.x;
    out.y = s.reboundLine.y;
    return true;
  }
  if (pick.faceHoop === false) {
    out.x = s.ballAt.x - p.at.x;
    out.y = s.ballAt.y - p.at.y;
    // A ball in his hands or at his feet doesn't turn him.
    return Math.hypot(out.x, out.y) > 0.5;
  }
  out.x = p.heading.x;
  out.y = p.heading.y;
  return true;
}

/** The crowd: on its feet for the side that just scored (or stole it, or won), else calm. `beat` alternates. */
export function crowdMood(s: HoopsSnapshot, m: Moments, time: number): { mood: Mood; beat: number } {
  const sm = (time - m.makeTick) * TICK_S;
  if (sm >= 0 && sm < ANIM.cheerMake) return { mood: m.makeSide, beat: Math.floor(sm * 6) % 2 };
  const ss = (time - m.stealTick) * TICK_S;
  if (ss >= 0 && ss < ANIM.cheerSteal) return { mood: m.stealSide, beat: Math.floor(ss * 6) % 2 };
  if (s.phase === 'over' && s.score.home !== s.score.away) return { mood: s.score.home > s.score.away ? 'home' : 'away', beat: Math.floor(time * TICK_S * 5) % 2 };
  return { mood: 'calm', beat: Math.floor(time * TICK_S * 0.8) % 2 };
}

/** Weight the one hit by range or a forceful finish. Never imply a second contact. */
export function hardMiss(e: HoopsEvent, men: HoopsSnapshot['men'] = []): boolean {
  return rimFinish(e, men) || e.zone === 'three' || e.zone === 'corner' || e.zone === 'heave' || e.zone === 'mid';
}

/** The loose ball spreads the upper cords, loads the hem then clears it. */
export function netFrame(m: Moments, time: number, dir: Dir, calm = false): NetFrame {
  const sm = (time - m.makeTick) * TICK_S;
  if (sm >= 0 && sm < ANIM.swish && attackDir(m.makeSide) === dir) {
    if (calm) return sm < 0.3 ? NET.swish : NET.rest;
    const clears = m.makeDunk ? 0.2 : 0.25;
    if (sm < 0.08) return NET.swish;
    if (sm < clears) return NET.stretch;
    if (sm < clears + 0.1) return NET.whip;
    return sm < 0.45 ? NET.swayA : NET.swayB;
  }
  const shake = rimShake(m, time, dir, calm);
  return shake === 0 ? NET.rest : shake > 0 ? NET.swayA : NET.swayB;
}

/** The rim and its cords settle quickly after a soft miss. */
export function rimShake(m: Moments, time: number, dir: Dir, calm = false): number {
  const ms = (time - m.missTick) * TICK_S;
  if (calm || ms < 0 || ms >= ANIM.rattle || attackDir(m.missSide) !== dir) return 0;
  const duration = m.missHard ? ANIM.rattle : 0.16;
  if (ms >= duration) return 0;
  return Math.floor(ms / 0.08) % 2 === 0 ? 1 : -1;
}

/** How far down the ring at the `dir` end is pulled, metres: a dunker's weight, then the spring of it. */
export function rimBend(s: HoopsSnapshot, m: Moments, time: number, dir: Dir, calm = false): number {
  return ringBend(sinceDunk(s, m, time, dir), s.reel || s.exhibition || m.makeFouled ? SHOW.hang : FINISH.hang, calm);
}

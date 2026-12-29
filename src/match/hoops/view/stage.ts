// src/match/hoops/view/stage.ts — where everyone and the ball are in the picture. Between
// the snapshot and the sprites: each body's floor point on screen, how high he is and which
// painted picture he shows (anim.ts chooses the action), and the ball, which is in the
// frame while someone has it and a sprite of its own in the air. The sim's flights start
// and end at chest height a pace from a body; here they start and end in the hands that
// are drawn, and a dunker is carried to the ring. Pure and Phaser-free, so the tests can
// follow the ball through a whole match. World px throughout, unsnapped.
//
// It only reads the match. Nothing it does reaches the sim.
import { openingCatch, openingTap, tipTime } from './opening';
import { chargeSlide, finishPickup, meetLob } from './contactWeight';
import { aimResponse, OffBall } from './offBall';
import { Dribble } from './dribble';
import { driveMove, plantFrom, shotMove, type DriveMove } from './offensiveFlair';
import { TICK_S } from '../../core/engine';
import { dist, type Vec } from '../../core/vec';
import { arcLift, ballPlace, progress } from '../ball';
import { attackDir, hoopAt, hoopOf } from '../court';
import { HOOPS } from '../knobs';
import { hooperMen, type LookFor } from './art/hooper/cast';
import type { HoopsEvent, HoopsSnapshot } from '../snapshot';
import { ANIM, beaten, blockContact, canPickOff, contester, cycleRate, dunkCarom, easeLift, isDunk, emptyMoments, faceToward, gathersAtRim, lookAt, newPick, passShown, pickAnim, reelDunk, rimCarom, shotShown, type AnimContext, type AnimPick, type Facing, type Moments, type Motion } from './anim';
import { BALL_TURNS, hooperAnchors, type Anchors, type Hooper } from './art/hooper/body';
import { CENTRE, FLOOR, hooperPose, WIDTH } from './art/hooper/poses';
import { swatTarget } from './art/hooper/swat';
import { FRAMES, GATHERED, holding, PICKUP, RELEASED, TIP_TOUCH, type HoopsAnim, type HooperPicture, type View, type Weight } from './art/hooper/picture';
import { RIM_RX } from './art/hoop';
import { BenchView, walkPose } from './bench';
import { courtToWorld, headingToScreen, keepInWindow, LIFT_PX, worldToCourt } from './layout';
import { guardSlide } from './guardSlide';
import { FINISH, SHOW, ringBend, turnAt, yawAt, type Show } from './show/choreo';
import { STYLES, type DunkCast } from './show/styles';

/** Where a tipped man's feet go so that he turns about his middle: world px from where they would be. */
export function tipped(roll: number, out: { x: number; y: number }): void {
  const r = (roll * Math.PI) / 180;
  out.x = -MIDDLE * Math.sin(r);
  out.y = -MIDDLE * (1 - Math.cos(r));
}

/** Frames are painted at two pixels to a world px. */
export const HOOPER_SCALE = 0.5;
/** The slamming hand carries the ball this far over the ring, world px. */
const OVER_RIM = 4;
const COLLECT: Weight = { move: 'collect', beat: 0 };
/** Maximum adjustment to the blocker's jump on either axis, in projected court px.
 * A far-side release on a tall lob can be just over 23 px beyond a straight arm. */
const BLOCK_REACH = 24;
/** A man going head over heels turns about this point of him, world px over his feet. */
const MIDDLE = 19;
/** A ball within this of a hoop (world px) and above this height (metres) is drawn between the back and the front of its ring. */
const AT_RIM = { px: 9, lift: 2.2 } as const;
/** A man picking up a loose ball draws it in from this far, metres. */
const REACH_M = 1.3;
/** Where the ball's path is cut (it leaves a hand, is tipped, a man turns under it) the gap closes this fast, per second. */
const CLOSE_RATE = 14;
/** A gap wider than this, world px, is the ball being somewhere else, not a cut. */
const GAP_MOST = 60;
/** How fast the speed a body is drawn at follows the one he moves at, per second: a tick's stumble is not a stop. */
const SPEED_RATE = 12;

/** The picture he hangs from the ring in as he lets go. */
const RING_FRAME = 4;
/** And takes this long to swing onto it, seconds. */
const SWING_S = 0.14;
/** Turn a picture round by sixths of a circle, as a man spinning to his left is seen. */
const ROUND: readonly (readonly [View, boolean])[] = [['front', false], ['side', false], ['back', false], ['back', true], ['side', true], ['front', true]];
const angle = (p: Facing): number => ROUND.findIndex(([v, l]) => v === p.view && l === p.left);
function spun(p: Facing, sixths: number): void {
  const at = angle(p);
  const [view, left] = ROUND[(((at + sixths) % 6) + 6) % 6]!;
  p.view = view;
  p.left = left;
}

/** No gather is seen for longer than this, ticks. */
const GATHER_MOST = (ANIM.gather + 0.15) / TICK_S;

export interface StageBody {
  /** Who is in this place in the picture: a substitution changes him. */
  hooper: Hooper;
  motion: Motion;
  facing: Facing;
  /** A turn in progress affects the drawing only. Ball anchors keep using facing. */
  turn?: { from: number; to: number; since: number } | undefined;
  /** First tick on the other shoulder of a running front dribble. */
  dribbleTurn?: number | undefined;
  picture: HooperPicture;
  /** Travel through a lead-and-follow cycle, independent of his running and dribbling reels. */
  shuffle: number;
  slideTime: number;
  /** The floor under him, and how high he is off it. */
  x: number;
  ground: number;
  up: number;
  /** Degrees he is tipped over, about his middle: head over heels in a dunk. */
  roll: number;
  /** Drawn away from his court spot, such as at the ring or taking a charge. */
  away: boolean;
  /** Going up for a dunk, on it or coming down from it. */
  airborne: boolean;
  /** How far he still is from the sim's spot, once whatever had him elsewhere is over: it closes quickly. */
  slip: { x: number; ground: number };
  slipping: boolean;
  atTable: boolean;
  /** Where a dunk put him: the floor under a man knocked down by it, or where the dunker was as it went in, and the tick it did. */
  fell: { x: number; ground: number; up: number; tick: number };
  /** The tick (with fraction) his gather began, or NaN. */
  gatherFrom: number;
}

/** A change of assignment can last a single tick. Give a free player that
 * tick to plant, then turn by one view at a time. A real touch, screen,
 * jump or seek always takes its own facing straight away. */
function facePlayer(b: StageBody, pick: AnimPick, time: number, reset: boolean): void {
  const f = b.picture;
  const was = f.view, left = f.left;
  f.view = pick.view ?? b.facing.view;
  f.left = b.facing.left;
  f.pivot = undefined;
  const running = pick.anim === 'run' || pick.anim === 'trudge';
  // Someone coming late to a box-out may get only a step before the
  // rebound. Let him plant into the brace. A set seal and its turn still lock.
  const seal = pick.seal && (pick.seal !== 'brace' || f.seal === 'set');
  if (reset || pick.view || pick.show || pick.ball || pick.weight || seal || pick.recovery !== undefined ||
      !(running || pick.anim === 'idle' || pick.anim === 'spent' || pick.anim === 'lane' ||
        pick.anim === 'defend' || (pick.anim === 'brace' && pick.moving) ||
        (pick.anim === 'celebrate' && pick.response))) {
    b.turn = undefined;
    return;
  }
  plantTurn(b, was, left, time, running, !!pick.seal);
}

function plantTurn(b: StageBody, was: View, left: boolean, time: number, running: boolean, sealing = false): void {
  const f = b.picture;
  if (!b.turn && was === f.view && left === f.left) return;
  const to = angle(f);
  if (b.turn?.to !== to) {
    const from = angle({ view: was, left });
    b.turn = left !== f.left || Math.abs(from - to) > 1 ? { from, to, since: time } : undefined;
  }
  const turn = b.turn;
  if (!turn) return;
  const distance = (turn.to - turn.from + 6) % 6;
  const steps = Math.min(distance, 6 - distance);
  const elapsed = time - turn.since;
  // After the first plant, fit a complete reversal into the next two
  // ticks so the guard is square again before his next shuffle.
  const age = steps === 3 && !sealing && elapsed >= 1 ? 1 + Math.floor((elapsed - 1) * 1.5) : Math.floor(elapsed);
  if (age > steps || age < 0) {
    b.turn = undefined;
    return;
  }
  // For a half turn, go through profile first. From profile favour the front.
  const forward = turn.from === 0 || turn.from === 3 || turn.from === 4;
  const direction = (distance === 3 ? forward : distance < 3) ? 1 : -1;
  const index = (turn.from + direction * age + 6) % 6;
  [f.view, f.left] = ROUND[index]!;
  if (running && f.view !== 'side') {
    const arriving = age > 0 && ROUND[(index - direction + 6) % 6]![1] !== f.left;
    const leaving = age < steps && ROUND[(index + direction + 6) % 6]![1] !== f.left;
    if (arriving || leaving) f.pivot = true;
  }
}

export interface StageBall {
  x: number;
  /** The floor under it, and how high its middle is. */
  ground: number;
  height: number;
  /** Drawn on its own; otherwise it is painted into the frame of whoever has it. */
  loose: boolean;
  /** Who has it in the picture, or -1. */
  by: number;
  /** Where it sorts, by floor. */
  depth: number;
}

type Loose = Extract<HoopsSnapshot['ball'], { kind: 'loose' }>;

interface Spot {
  x: number;
  ground: number;
  height: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number): number => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
function easeTo(ball: Spot, at: Spot, amount: number): void {
  ball.x = mix(ball.x, at.x, amount);
  ball.ground = mix(ball.ground, at.ground, amount);
  ball.height = mix(ball.height, at.height, amount);
}

/** A short carom can project through the net. Curl round the lip on the side of the bounce. */
function rimCurl(dx: number, u: number, end = 0.6): number {
  const clear = Math.max(0, AT_RIM.px - Math.abs(dx) * ANIM.reboundBy);
  const t = clamp01(u / end);
  // A straight drop in this projection needs a side too.
  return (dx < 0 ? -1 : 1) * clear * 4 * t * (1 - t);
}
/** Start at the last grip and rejoin the flight by the earliest catch. */
function rimLift(u: number, from = OVER_RIM, peak = RIM_RX): number {
  const t = clamp01(u / ANIM.reboundTake);
  return (1 - t) * (from + peak * 4 * t);
}
/** Leave some speed at either end of a short reach, especially for a late jumper. */
function reach(t: number): number {
  return mix(smooth(t), clamp01(t), 0.45);
}
// Use the same takeoff window before and after the award. A chaser can
// get close enough to leap yet take another tick to reach the landing spot.
function canJump(now: HoopsSnapshot, f: { t0: number; ticks: number; to: Vec; chaser: number }, m: Moments): boolean {
  if (m.blockTick === f.t0 && (f.chaser === m.blockOn || f.chaser === m.blockPlayer)) return false;
  const cutoff = ANIM.reboundBy * f.ticks;
  return !!now.reboundApproach?.some((at, tick) => tick < cutoff && dist(at, f.to) < ANIM.reboundM);
}

function tooCloseToHorn(now: HoopsSnapshot, to: Vec, spare: number): boolean {
  const start = now.reboundApproach?.[0];
  return spare * TICK_S <= HOOPS.rebound.gatherBy && !!start && dist(start, to) > HOOPS.rebound.reach;
}

/** The horn wins a tie with the rebound. When a chase could run
 * into the break, keep the hands open until the player actually has it. */
function lateRebound(now: HoopsSnapshot, m: Moments): AnimContext['lateRebound'] {
  const f = now.ball;
  const held = now.delayedRebound;
  if (held && f.kind === 'held') {
    if (held.chaser !== f.by || !canJump(now, held, m)) return 'floor';
    if (held.t0 === m.rimMiss?.tick && tooCloseToHorn(now, held.to, held.spare)) return 'floor';
    return;
  }
  if (f.kind !== 'loose' || !rimCarom(now, m)) return;
  // At full time the approach history is gone. Keep a late reach
  // on the last picture when the loose ball has already come down.
  if (now.phase === 'over') return now.tick > f.t0 + f.ticks ? 'floor' : 'horn';
  if (now.phase !== 'rebound' || !now.clock.running) return;
  const spare = Math.round(now.clock.game / TICK_S) - (f.t0 + f.ticks - now.tick);
  if (spare <= 0) return 'horn';
  if (tooCloseToHorn(now, f.to, spare)) return 'floor';
  return undefined;
}
/** A way of facing as a number, 0 to 5. */
const turn = (f: Facing): number => (f.view === 'front' ? 0 : f.view === 'side' ? 2 : 4) + (f.left ? 1 : 0);
const nobody = (): never => {
  throw new Error('a ball in flight has no holder');
};

export class Stage {
  /** The twenty, by id. */
  readonly men: readonly Hooper[];
  readonly dunks: DunkCast;
  /** Everyone who isn't. */
  readonly bench: BenchView;
  /** The ten places on the floor. */
  readonly bodies: StageBody[];
  private readonly dribbles: Dribble[];
  readonly ball: StageBall = { x: 0, ground: 0, height: 0, loose: true, by: -1, depth: 0 };
  readonly moments: Moments = emptyMoments();
  /** The dunk being watched, or null. */
  show: Show | null = null;
  private readonly pick = newPick();
  /** What is going on in the picture: the snapshot its state comes from, and the time. */
  readonly ctx: AnimContext = { snap: null as unknown as HoopsSnapshot, time: 0, moments: this.moments };
  private readonly vec = { x: 0, y: 0 };
  private readonly pt = { x: 0, y: 0 };
  private readonly hand: Spot = { x: 0, ground: 0, height: 0 };
  private readonly turned: Facing = { view: 'front', left: false };
  /** The gap still closing between where the ball was and the path it is on, and which path that is. */
  private readonly gap: Spot = { x: 0, ground: 0, height: 0 };
  private path = NaN;
  /** The tick the dunk in the air took off, or NaN. */
  private flight = NaN;
  /** The snapshot last shown. */
  private lastTick = -1;
  /** Where the ball was in the last picture. */
  private readonly was: Spot = { x: 0, ground: 0, height: 0 };
  /** A picture to ask about without showing it. */
  private readonly asked: HooperPicture = { anim: 'idle', frame: 0, view: 'front', left: false, moving: false, ball: true };

  /** For the match `s` is from, at whatever tick. */
  constructor(s: HoopsSnapshot, lookFor?: LookFor, readonly offBall = new OffBall(), private readonly calm = false) {
    this.men = hooperMen(s.men, lookFor);
    this.dunks = { preferred: this.men.map(h => h.look.motion?.dunk), chosen: new WeakMap() };
    this.bench = new BenchView(this.offBall.table, s);
    this.bench.reducedMotion = this.calm;
    this.dribbles = s.players.map(() => new Dribble());
    this.bodies = s.players.map((p) => this.men[p.man]!).map((hooper, i) => ({
      hooper,
      motion: { speed: 0, cycle: i * 0.29, gather: -1, atRim: false, boarding: false, lift: 0, moving: false, floored: NaN },
      shuffle: 0, slideTime: -Infinity,
      facing: { view: hooper.strip.side === 'home' ? 'front' : 'back', left: hooper.strip.side === 'away' },
      picture: { anim: 'idle', frame: 0, view: 'front', left: false, moving: false, ball: false, blink: false },
      x: 0,
      ground: 0,
      up: 0,
      roll: 0,
      away: false,
      airborne: false,
      slip: { x: 0, ground: 0 },
      slipping: false,
      atTable: false,
      fell: { x: 0, ground: 0, up: 0, tick: NaN },
      gatherFrom: NaN,
    }));
  }

  /**
   * The picture `alpha` of the way from `prev` to `cur`, `dt` seconds of play after the
   * last. `moments` must be read already, and `history` is every event so far. After a jump (a seek, a step) nothing eases.
   */
  update(prev: HoopsSnapshot, cur: HoopsSnapshot, alpha: number, dt: number, jumped: boolean, history: readonly HoopsEvent[] = []): void {
    // What is going on is the earlier snapshot's until the later one's tick arrives, so a flight is seen to its end.
    // (No tick follows full time, so the play stops part of the way to it.)
    this.ctx.snap = alpha < 1 && cur.phase !== 'over' ? prev : cur;
    this.ctx.time = prev.tick + (cur.tick - prev.tick) * alpha;
    // A step or seek supplies the approach as prev. In play the next
    // interpolation starts with the ball already in the new hands.
    const tipped = cur.phase === 'loose' && prev.ball.kind === 'pass' && prev.ball.fate === 'deflected';
    if (prev.tick + 1 === cur.tick && (cur.tick === this.moments.stealTick || tipped)) this.ctx.approach = prev;
    else if (jumped || (this.ctx.approach && this.ctx.snap.tick !== this.ctx.approach.tick + 1)) this.ctx.approach = undefined;
    this.ball.by = -1;
    this.show = null;
    this.settle(jumped);
    this.ctx.lateRebound = lateRebound(this.ctx.snap, this.moments);
    this.ctx.boarder = this.boarder(this.ctx.snap);
    // A chaser still outside the jump window meets the miss with
    // open hands on the floor, even when there is time on the clock.
    const chase = this.ctx.snap.ball;
    if (!this.ctx.lateRebound && this.ctx.boarder === undefined && this.ctx.snap.phase === 'rebound'
        && chase.kind === 'loose') {
      this.ctx.lateRebound = 'floor';
    }
    // The lab's single-tick button has zero elapsed play time. Keep the dribble
    // across consecutive steps, but discard any unfinished transfer on a seek.
    const step = jumped && dt === 0 && this.lastTick >= 0 && this.ctx.snap.tick === this.lastTick + 1;
    this.lastTick = this.ctx.snap.tick;
    this.offBall.read(prev, cur, history);
    this.bench.update(this.ctx.snap, this.ctx.time, history, this.moments);
    const move = driveMove(this.ctx.snap, this.ctx.time, this.men);
    for (let i = 0; i < this.bodies.length; i++) this.body(i, prev, cur, alpha, dt, jumped, step, move, history);
    if (this.ctx.snap.impact) meetLob(this.ctx.snap, this.ctx.time, this.bodies);
    this.placeBall(prev, cur, alpha, dt, jumped);
    const m = this.moments;
    const { tick } = this.ctx.snap;
    const ball = (this.ctx.approach ?? this.ctx.snap).ball;
    if (m.strippedFrom >= 0 && m.stealPlayer >= 0 && this.ball.by === m.strippedFrom && tick + 1 === m.stealTick) {
      this.reach(this.bodies[m.stealPlayer]!, false);
    } else if (ball.kind === 'pass' && ball.by !== null) {
      // A very short pass can already be at the tip while the ball is
      // still leaving the passer's hand. Aim at that hand from the start.
      const thief = this.bodies[ball.by]!;
      if (thief.picture.swipe === 'tip' && thief.picture.frame === 2) this.reach(thief, true);
    }
    this.swat();
    this.offBall.show(this.ctx.snap, this.ctx.time, this.bodies, this.ball, this.calm);
  }

  /** Reach for the actual bounce or pass. Keep three distances and heights
   * per action in the frame store. A pass out of reach stays out of reach. */
  private reach(thief: StageBody, tip: boolean): void {
    const dx = (this.ball.x - thief.x) * (thief.picture.left ? -1 : 1);
    const up = thief.ground - thief.up - (this.ball.ground - this.ball.height);
    const across = tip ? dx : Math.abs(dx);
    const reach = across < 7 ? 3 : across < 15 ? 11 : 18;
    const lift = tip ? (up < 15 ? 12 : up < 21 ? 18 : 24) : (up < 9 ? 7 : up < 15 ? 12 : 18);
    // Four drawing texels to a world pixel, in his own unmirrored pose.
    thief.picture.contact = { x: (dx < 0 && !tip ? -reach : reach) * 4, up: lift * 4 };
  }

  /** Who a dunk is over is settled as it goes up: whoever else comes near while he hangs there, it is still that man. */
  private settle(jumped: boolean): void {
    const now = this.ctx.snap;
    const dunk = now.ball.kind === 'shot' && isDunk(now);
    const t0 = now.ball.kind === 'shot' ? now.ball.t0 : NaN;
    if (!dunk) this.ctx.under = undefined;
    else if (this.ctx.under === undefined || t0 !== this.flight || jumped) this.ctx.under = contester(now);
    this.flight = dunk ? t0 : NaN;
  }

  private body(i: number, prev: HoopsSnapshot, cur: HoopsSnapshot, alpha: number, dt: number, jumped: boolean, step: boolean, move: DriveMove | undefined, history: readonly HoopsEvent[]): void {
    const { pick, ctx, vec } = this;
    const b = this.bodies[i]!;
    const now = ctx.snap;
    // Men who change places in a timeout do it where they stand: each is followed, not his place.
    const { man } = now.players[i]!;
    const swapped = prev.players[i]!.man !== cur.players[i]!.man;
    const spot = (s: HoopsSnapshot): HoopsSnapshot['players'][number] => (swapped && s.players.find((x) => x.man === man)) || s.players[i]!;
    const p = spot(cur);
    const q = spot(prev);
    if (jumped || swapped || b.atTable || b.hooper !== this.men[man]) b.motion.chasing = undefined;
    // The new man is seen from the tick he takes the place, where the old one left it.
    if (b.hooper !== this.men[man]) {
      b.motion.lift = 0;
      b.away = b.slipping = false;
    }
    b.hooper = this.men[man]!;
    const span = (cur.tick - prev.tick) * TICK_S;
    const speed = span > 0 ? Math.hypot(p.at.x - q.at.x, p.at.y - q.at.y) / span : 0;
    b.motion.travelSpeed = speed;
    b.motion.speed = jumped ? speed : b.motion.speed + (speed - b.motion.speed) * (1 - Math.exp(-dt * SPEED_RATE));
    // The gather starts on the same tick even when first seen halfway up.
    const takeoff = now.takeoff?.id === i ? now.takeoff : undefined;
    const gathering = now.phase === 'shot' && now.ball.kind === 'held' && now.ball.by === i;
    if (!gathering) b.gatherFrom = NaN;
    else if (takeoff) {
      b.gatherFrom = takeoff.start;
      b.motion.atRim = gathersAtRim(takeoff, takeoff.speed);
    }
    // Older snapshots and the standalone reel time it from the first picture.
    else if (!(ctx.time >= b.gatherFrom && (!jumped || ctx.time - b.gatherFrom <= GATHER_MOST))) {
      b.gatherFrom = ctx.time;
      b.motion.atRim = gathersAtRim(now.players[i]!, b.motion.speed);
    }
    b.motion.gather = gathering ? (ctx.time - b.gatherFrom) * TICK_S : -1;
    b.motion.boarding = ctx.boarder === i;
    // A seek starts him from rest or from a run, not from what he was doing before it.
    if (jumped) {
      b.motion.moving = false;
      b.motion.floored = NaN;
    }
    if (step && b.picture.anim === 'dribble') b.motion.cycle += TICK_S * cycleRate('dribble', b.motion.speed);
    // A paused single step travels a tick even though no wall time has elapsed.
    // Carry that distance into the first chase strides without advancing the ball.
    if (step && now.recovery?.defender === i) b.motion.cycle += TICK_S * now.recovery.speed / ANIM.strideM;
    pickAnim(i, b.motion, ctx, pick);
    b.motion.chasing = pick.weight ? undefined : pick.chasing;
    if (pick.ball && pick.weight && alpha < 1) finishPickup(pick, cur, alpha);
    // A dribble starts in the hand (after a jump there is no telling when it started).
    if (pick.anim === 'dribble' && ((jumped && !step) || b.picture.anim !== 'dribble')) {
      b.motion.cycle = 0;
      pick.frame = 0;
    }
    // The first bounce after an inbound can last just one tick before the
    // offence sets. Stay open to the court while his feet finish the stride.
    if (pick.anim === 'dribble' && b.motion.cycle < 1 / FRAMES.dribble &&
        now.phase === 'half-court' && now.players[i]!.job === 'handle' && !now.caught) pick.faceHoop = true;
    b.motion.moving = pick.moving || pick.anim === 'run' || pick.anim === 'trudge';
    // Use the first actual bounce of each attempt. The dribble already
    // restarts in the hand on a seek and after the tap back from the lane.
    b.picture.atLine = !this.calm && now.phase === 'free-throw' && pick.anim === 'dribble'
      && pick.ball && !pick.moving && b.motion.cycle < 1 && pick.frame > 0;
    // Holding a defensive pose mustn't shift the stride he brings into
    // the next play. Advance the clock at his actual pace.
    const stride = pick.chasing === undefined || pick.anim === 'spent' ? pick.anim
      : b.motion.speed > ANIM.slideTo ? 'run' : 'defend';
    b.motion.cycle += dt * cycleRate(stride, b.motion.speed);
    // (Time stops at full time, so nobody is left on his way down.)
    // Blocks, misses and fouls have a timed descent. A second speed
    // limit can leave a lob receiver in mid-air at the landing pose.
    const m = ctx.moments;
    const blocked = m.blockOn === i && now.ball.kind === 'loose' && now.ball.t0 === m.blockTick;
    const landing = !!pick.landing || pick.weight?.move === 'finish';
    const reaching = pick.anim === 'rebound' && b.motion.boarding && rimCarom(now, m);
    const lift = landing || reaching || jumped || now.phase === 'over' || pick.show || pick.challenge || blocked ? pick.lift : easeLift(b.motion.lift, pick.lift, dt);
    // Keep his takeoff shoulder as the base for the turn to the ring.
    const timing = pick.show?.quick ? FINISH : SHOW;
    const airborne = (!!pick.show && pick.show.s < timing.land) || beaten(now, ctx.moments, i, ctx.time);
    const aim = pick.swipe && !pick.faceHoop && ctx.approach ? ctx.approach : now;
    // On a slow display the guard can go straight from reaching for the
    // tap to pushing it down. Recover the same grip as on a single step.
    const tipPush = pick.anim === 'dribble' && p.slot === 0 && now.possession === 1 && now.phase === 'bring-up'
      && ((prev.ball.kind === 'held' && prev.ball.by === i && openingCatch(prev))
        || (!jumped && b.picture.anim === 'hold' && !b.picture.ball));
    if (!(airborne && b.airborne && !jumped) && lookAt(aim, i, pick, vec)) {
      // A seal or a nod can start in a facing dead band. Anchor it to the same
      // end on a seek as in play, independent of which way he arrived.
      if (pick.seal || (pick.show?.quick && pick.show.s >= FINISH.up)) {
        b.facing.view = 'front';
        b.facing.left = now.dir < 0;
      }
      headingToScreen(vec.x, vec.y, vec);
      const pickup = pick.anim === 'hold' && now.phase === 'loose' && p.side !== now.offence;
      const contest = pick.challenge || pick.landing || (takeoff && pick.faceHoop);
      const tip = pick.anim === 'jumpBall' || tipPush || (p.slot === 0 && p.side === now.offence && (openingTap(now) || openingCatch(now)));
      if (pick.weight || pick.swipe || pickup || contest || tip || pick.recovery !== undefined || pick.anim === 'pass' || pick.anim === 'receive' || (pick.anim === 'rebound' && now.ball.kind !== 'toss')) {
        // For a contest, catch or recovery resolve even near-vertical directions
        // from this play. A seek must not inherit an unrelated earlier turn.
        b.facing.view = 'front';
        b.facing.left = vec.x < 0;
        if (pick.challenge && now.takeoff) {
          // When either shoulder could lead, favour the release hand.
          // A head-on lob goes behind his head. A running catch across
          // the screen carries the ball towards the hoop instead.
          const { at, side, lob } = now.takeoff;
          const hoop = hoopOf(side);
          const line = headingToScreen(hoop.x - at.x, hoop.y - at.y, this.pt);
          const behind = lob && Math.abs(line.y) > Math.abs(line.x);
          b.facing.left = behind ? line.x > 0 : line.x < 0;
        }
      }
      // A near-vertical shot uses the actual side of the rim. Use the same
      // shoulder while squaring up so a breath cannot undo the gather.
      if (pick.anim === 'hold' && pick.faceHoop && now.phase === 'half-court') b.facing.left = vec.x < 0;
      faceToward(vec.x, vec.y, b.facing);
      // Near vertical his heading can cross the centre twice in a single
      // stride. Keep the same guard shoulder towards the attacking end.
      if (pick.recovery !== undefined && Math.abs(vec.x) < 0.4 * Math.abs(vec.y)) b.facing.left = now.dir < 0;
    }
    b.airborne = airborne;
    const f = b.picture;
    // Follow the previous grip even if the new heading mirrors the player.
    // The tip has a fixed catch, so we can recover the grip even on a
    // seek straight to the first bounce.
    const lastX = (tipPush ? this.inHands(i, 'hold', 0, 0).x : this.ball.x) - b.x;
    // A short pass can have only one picture before full extension.
    // Gather through the middle when the last grip was on the other side.
    const across = b.facing.left ? -lastX : lastX;
    const carried = f.ball && pick.ball && !swapped && (!jumped || step);
    const low = f.anim === 'dribble' && across >= 0 && this.ball.height - b.up < 9;
    if (carried && pick.anim === 'jumpShot' && pick.frame === 0 && gathering && b.motion.gather < TICK_S) {
      // A quick pull-up can start at the bottom of the bounce or across
      // the body from a board. Carry that grip up over the first tick.
      if (f.anim !== 'jumpShot') {
        const middle = (f.anim === 'hold' || f.anim === 'rebound') && across < -2;
        f.entry = low || (f.anim === 'rebound' && this.ball.height - b.up < 9) ? 1 : middle ? 0 : undefined;
      } else if (f.grip?.from !== 'hold') f.entry = undefined;
      if (f.entry !== undefined) {
        pick.grip = { from: 'hold', frame: 0, step: Math.round(6 * b.motion.gather / TICK_S) };
      }
    } else if (carried && pick.anim === 'pass' && pick.frame === 1) {
      if (f.anim !== 'pass') {
        const middle = f.anim === 'dribble' ? Math.abs(across) < 3 : across < -2;
        f.entry = low ? 1 : middle ? 0 : undefined;
      } else if (f.entry === 1 && now.ball.kind === 'pass' && ctx.time - now.ball.t0 >= 0.5) f.entry = undefined;
    } else if (carried && pick.anim === 'hold') {
      // Give at the knees on a low bounce. Bring a catch through the
      // middle before he squares up or turns under a secured board.
      // Keep the first grip until the next breathing beat or next action.
      if (f.anim === 'hold' && f.left !== b.facing.left) {
        f.entry = 0;
      } else if (f.anim !== 'hold' || f.frame !== pick.frame) {
        const middle = f.anim === 'receive' || (f.anim === 'rebound' && across < -2);
        f.entry = low ? 1 : middle ? 0 : undefined;
      }
    } else if (pick.anim !== 'dribble' || pick.frame >= 3 || (jumped && !step && !tipPush) || swapped) f.entry = undefined;
    else if (tipPush || (f.anim !== 'dribble' && f.ball)) f.entry = lastX < -4 ? -1 : lastX > 4 ? 1 : 0;
    // A charge slides back on its own clock, including on a seek.
    const wasCharge = f.weight?.move === 'charge';
    const wasJumping = f.anim === 'jumpBall';
    const previousLeft = f.left;
    const dribbling = f.anim === 'dribble' && f.view === 'front' && !f.flair;
    const walk = this.offBall.table.walk(now, ctx.time, man);
    const reset = jumped || this.lastTick < 0 || swapped || now.phase === 'over';
    if (walk && !pick.ball && !pick.weight &&
        (pick.anim === 'run' || pick.anim === 'trudge' || pick.anim === 'idle' || pick.anim === 'spent')) {
      const was = f.view;
      const player = now.men[man]!;
      f.pivot = undefined;
      walkPose(f, walk, player.legs < ANIM.tired || player.hurt, ctx.time);
      // The man called off still has to turn around. His replacement
      // takes a fresh heading, even when the swap happens in this step.
      if (!reset && walk.kind === 'off' && walk.via.length) {
        plantTurn(b, was, previousLeft, ctx.time, f.anim === 'run' || f.anim === 'trudge');
      } else b.turn = undefined;
    } else {
      facePlayer(b, pick, ctx.time, reset || b.atTable || !!walk);
      f.anim = pick.anim;
      f.frame = pick.frame;
    }
    f.signal = undefined;
    f.weight = pick.weight;
    f.recovery = pick.recovery;
    f.challenge = pick.challenge;
    if (dribbling && f.anim === 'dribble' && f.view === 'front' && !jumped && !swapped && move?.by !== i) {
      if (previousLeft !== f.left) b.dribbleTurn = now.tick;
      if (b.dribbleTurn === now.tick) f.pivot = true;
    } else b.dribbleTurn = undefined;
    const turnToRim = pick.show ? this.rimTurn(b.facing, pick.show) : 0;
    const air = pick.show;
    f.tuck = undefined;
    if (air?.part === 'air' && (turnToRim || STYLES[air.style].yaw)) {
      const from = air.oop ? SHOW.lobCaught : 0;
      const steer = turnToRim * smooth((air.a - from) / (SHOW.slam - from));
      const turn = turnAt(air.style, air.a, air.oop) + steer;
      // A change of facing occurs at 2.5 and 5.5. Keep the ball in
      // the hands across the midline instead of reflecting it instantly.
      const part = (angle(f) + turn + 6.5) % 3;
      const tuck = Math.round(6 * (1 - 2 * Math.min(part, 3 - part)));
      if (tuck > 0) f.tuck = tuck;
      spun(f, Math.round(turn));
    } else {
      if (air && air.s < timing.up) {
        if (turnToRim) spun(f, turnToRim);
      } else if (air?.part === 'after') {
        // Plant on the release line and turn through profile to the passer
        // or camera. The longer show has a second turn away from the crowd.
        const leaving = !air.quick && air.s >= timing.strut;
        const elapsed = air.s - (leaving ? timing.strut : timing.up);
        if (elapsed < 0.1) {
          const start = leaving ? angle({ view: 'front', left: attackDir(p.side) < 0 }) : angle(b.facing) + turnToRim;
          const delta = (start - angle(f) + 9) % 6 - 3;
          spun(f, Math.round(delta * (1 - elapsed / 0.1)));
        }
      }
      if (pick.yaw) spun(f, pick.yaw);
    }
    f.moving = pick.moving;
    const grip = air?.part === 'air' && air.oop ? (air.a - SHOW.lobCaught) / 0.1 : 1;
    f.grip = pick.grip;
    f.ball = pick.ball;
    f.response = pick.response;
    f.blink = pick.blink;
    if (f.response && this.calm) {
      f.response.beat = 3;
      f.blink = false;
      if (f.anim === 'celebrate') f.frame = 3;
    }
    if (f.response) aimResponse(now, now.players[i]!, b, m);
    // A planted showman holds his wrist through either result. Only turn
    // the drawing. The release anchor still uses the ordinary heading.
    const shot = now.ball;
    if (shot.kind === 'shot' && shot.shooter === i && shot.zone !== 'rim' && shot.points !== 1
      && b.hooper.look.motion?.reaction === 'showman' && (f.anim === 'idle' || f.anim === 'spent')
      && !f.weight && !now.reel && !now.exhibition) {
      const facing = this.onceHeld(i, now);
      f.view = facing.view;
      f.left = facing.left;
      f.anim = 'jumpShot';
      f.frame = FRAMES.jumpShot - 1;
    }
    const dribble = this.dribbles[i]!;
    if (jumped && !step) dribble.reset();
    f.flair = undefined;
    f.rising = undefined;
    f.plant = undefined;
    f.biteLeft = undefined;
    if (move?.by === i && f.anim === 'dribble') {
      f.flair = move.kind;
      f.view = move.face.view;
      f.left = move.face.left;
      f.frame = Math.floor(move.cycle * FRAMES.dribble);
      // Turn the shoulders through the same six views used by a dunk.
      if (move.kind === 'spinMove') spun(f, (move.left ? -1 : 1) * Math.round(move.cycle * 6));
      f.moving = true;
      f.entry = undefined;
      f.handle = dribble.attack(now, move, f);
      // Sound reads the crossing of a half-cycle from here.
      b.motion.cycle = Math.round(b.motion.cycle - move.cycle) + move.cycle;
    } else {
      f.handle = f.anim === 'dribble' ? dribble.pick(now, i, f) : dribble.collect(man, f, ctx.time, lastX);
      if (takeoff) {
        f.flair = shotMove(now, history, b.hooper, f);
        if (f.flair && f.frame > 0 && f.frame < 4 && gathering) {
          f.rising = b.motion.gather * RELEASED[f.anim]! / ANIM.gather >= f.frame + 0.5;
        }
      }
      if (move?.kind === 'breaker' && now.recovery?.defender === i && f.recovery !== undefined && f.recovery < 2 && f.anim === 'defend') {
        f.flair = 'bite';
        f.biteLeft = move.left !== f.left;
      }
    }
    // Take the low grip into an immediate dribble or shot. The
    // approach survives a seek, even when the shooter changes shoulders.
    const r = now.looseReach;
    if (f.frame === 0 && r?.player === i && r.man === man && r.caught !== undefined && ctx.time - r.caught < 4) {
      if (f.anim === 'dribble' && ctx.time - r.caught < 2) f.entry = r.dx < r.dy ? -0.5 : 0.5;
      if (f.anim === 'dunk') f.handle = (r.dx < r.dy) === f.left ? 'centre' : 'scoop';
      if ((f.anim === 'jumpShot' || f.anim === 'layup') && gathering && b.motion.gather < TICK_S) {
        // A scoop records its own side. Start there on playback and on a
        // seek, even if the last held frame suggested a cross-body grip.
        if (f.grip?.from === 'hold') f.grip = undefined;
        const first = b.motion.gather < TICK_S / 2;
        f.entry = r.dx < r.dy ? (first ? -1 : -0.5) : (first ? 1 : 0.5);
      }
    }
    f.seal = pick.seal;
    f.swipe = pick.swipe;
    // Keep the reach through the first pull. A seek has no prior bounce.
    if (jumped || f.swipe !== 'strip' || f.frame >= 2) f.contact = undefined;
    courtToWorld(mix(q.at.x, p.at.x, alpha), mix(q.at.y, p.at.y, alpha), 0, this.pt);
    // The lateral reach in a block has its own easing back to the floor point.
    const [wasX, wasGround, wasAway] = [b.x, b.ground, b.away && !b.atTable && !wasCharge && !wasJumping && f.anim !== 'contest' && !blocked && !pick.landing && !reaching];
    f.swat = undefined;
    b.x = this.pt.x;
    b.ground = this.pt.y;
    if (move?.by === i && f.anim === 'dribble') {
      f.plant = plantFrom(move.at, b.x, b.ground, f.left);
    } else if (takeoff && f.flair && f.frame < 2) {
      f.plant = plantFrom(takeoff.at, b.x, b.ground, f.left);
    }
    const previous = f.slide;
    f.slide = undefined;
    if (f.anim === 'defend' && now.players[i]!.job !== 'box-out') {
      const tired = now.men[man]!.legs < ANIM.tired;
      const direction = !span && step ? worldToCourt(b.x - wasX, b.ground - wasGround, vec) : null;
      f.slide = guardSlide(direction ? direction.x : p.at.x - q.at.x, direction ? direction.y : p.at.y - q.at.y, f.left, tired, f.moving);
      if (f.moving) {
        // Count the distance actually drawn, including single steps with dt=0.
        // Enter the stance, substitute or seek on a planted pair of shoes.
        const elapsed = ctx.time - b.slideTime;
        if (!previous || swapped || elapsed < 0 || (jumped && elapsed > 1) || (!previous.dx && !previous.dy)) b.shuffle = 0;
        else {
          // Reverse the reel on a cut back. The lead shoe can also
          // change on a small turn through screen vertical. Offset
          // half a step to keep the same shoe airborne in either case.
          const mirror = previousLeft === f.left ? 1 : -1;
          const reverse = mirror * previous.dx * f.slide.dx + previous.dy * f.slide.dy < 0;
          const swapLead = mirror * (previous.dx || -previous.dy) * (f.slide.dx || -f.slide.dy) < 0;
          if (reverse) b.shuffle = 1 - b.shuffle;
          if (swapLead !== reverse) b.shuffle += 0.5;
          worldToCourt(b.x - wasX, b.ground - wasGround, vec);
          b.shuffle = (b.shuffle + Math.hypot(vec.x, vec.y) / ANIM.shuffleM) % 1;
        }
        f.frame = Math.round(b.shuffle * FRAMES.defend) % FRAMES.defend;
      }
      b.slideTime = ctx.time;
    }
    b.up = lift * LIFT_PX;
    // Forwards, whichever way that is on the screen.
    b.roll = (b.facing.left ? -pick.roll : pick.roll) * smooth(grip);
    b.away = pick.toRim > 0;
    if (pick.show) this.show = pick.show;
    // Down off the ring and wanted: he drops the act and gets there.
    if (pick.show && pick.show.s > timing.up) pick.toRim *= mix(1, this.idle(i, prev, cur, alpha), smooth((pick.show.s - timing.up) / 0.25));
    if (pick.anim === 'jumpBall') this.jump(i, now, pick.lift / ANIM.rebound);
    else if (pick.toRim > 0) this.toRim(i, now, pick, turnToRim, grip);
    else this.under(i, prev, cur, alpha);
    // The rim can pull him well below the scripted apex. Ease from the
    // height the last frame showed if a whistle cuts the flight short.
    b.motion.lift = b.up / LIFT_PX;
    if (pick.weight?.move === 'charge') {
      b.away = true;
      if (!walk) chargeSlide(now, ctx.time, b);
    }
    b.atTable = !!walk;
    if (walk) {
      courtToWorld(walk.at.x, walk.at.y, 0, this.pt);
      b.away ||= b.x !== this.pt.x || b.ground !== this.pt.y;
      b.x = this.pt.x;
      b.ground = this.pt.y;
      b.slip.x = b.slip.ground = 0;
      b.slipping = false;
      if (pick.ball) this.ball.by = i;
      return;
    }
    // Let go of early (his free throw, a quick inbound), he slides back to his spot rather than jumping there.
    if (jumped || b.away) b.slip.x = b.slip.ground = 0;
    else if (wasAway) {
      if (!b.slipping) {
        b.slip.x = wasX - b.x;
        b.slip.ground = wasGround - b.ground;
      }
      const left = Math.exp(-dt * CLOSE_RATE);
      b.slip.x *= left;
      b.slip.ground *= left;
      b.away = Math.hypot(b.slip.x, b.slip.ground) > 0.05;
      if (b.away) {
        b.x += b.slip.x;
        b.ground += b.slip.ground;
      }
      b.slipping = b.away;
      if (pick.ball) this.ball.by = i;
      return;
    }
    b.slipping = false;
    if (pick.ball) this.ball.by = i;
  }

  /** Allow for the different projected floors and the players' heights.
   * Both jump to the same point. The shape of the arm never has to stretch.
   * The extra space between the heads closes as the feet come down. */
  private jump(i: number, s: HoopsSnapshot, rise: number): void {
    const b = this.bodies[i]!;
    const gap = headingToScreen(attackDir(s.players[i]!.side) * HOOPS.tip.gap, 0, this.vec);
    const target = this.inHands(i, 'jumpBall', TIP_TOUCH, 0);
    b.x += (gap.x - (target.x - b.x)) * (s.ball.kind === 'pass' ? rise : 1);
    b.up = (HOOPS.tip.peak * LIFT_PX - gap.y - target.height) * rise;
    b.away = true;
  }

  /** Who goes up for the miss. A chaser arriving later collects it on
   * the floor. Neither end of a block goes up for the loose ball again. */
  private boarder(now: HoopsSnapshot): number | undefined {
    const f = now.ball;
    if (f.kind !== 'loose' || now.phase !== 'rebound') return;
    if (this.ctx.lateRebound) return;
    return canJump(now, f, this.moments) ? f.chaser : undefined;
  }

  /** The man a dunk is thrown down on: knocked back off his feet as it goes in, then up and after the play. */
  private under(i: number, prev: HoopsSnapshot, cur: HoopsSnapshot, alpha: number): void {
    const b = this.bodies[i]!;
    const now = this.ctx.snap;
    const shot = now.ball;
    if (this.ctx.under === i && shot.kind === 'shot' && reelDunk(now)) {
      b.motion.floored = shot.t0 + shot.ticks;
      b.fell.x = b.x;
      b.fell.ground = b.ground;
      return;
    }
    const s = (this.ctx.time - (b.motion.floored ?? NaN)) * TICK_S;
    if (b.motion.floored !== this.moments.makeTick || !(s >= 0 && s < SHOW.mended) || this.pick.ball) return;
    const p = now.players[i]!;
    const hoop = hoopOf(p.side === 'home' ? 'away' : 'home');
    // Away from the ring he was guarding.
    const [dx, dy] = [p.at.x - hoop.x, p.at.y - hoop.y];
    const far = Math.max(0.3, Math.hypot(dx, dy));
    const push = (SHOW.shove * (1 - (1 - clamp01(s / 0.25)) ** 2)) / far;
    courtToWorld(dx * push, dy * push, 0, this.pt);
    const w = (1 - smooth((s - SHOW.floored) / (SHOW.mended - SHOW.floored))) * this.idle(i, prev, cur, alpha);
    b.x = mix(b.x, b.fell.x + this.pt.x, w);
    b.ground = mix(b.ground, b.fell.ground + this.pt.y, w);
    b.away = true;
  }

  /** How free a man is to be somewhere the sim hasn't got him, 1 to 0: by the time the ball reaches him he is where it has. */
  private idle(i: number, prev: HoopsSnapshot, cur: HoopsSnapshot, alpha: number): number {
    const f = this.ctx.snap.ball;
    if (f.kind === 'pass') return f.receiver === i || f.by === i || f.passer === i ? 1 - smooth((this.ctx.time - f.t0) / f.ticks / 0.7) : 1;
    if (f.kind !== 'loose' || f.chaser !== i) return 1;
    const [p, q] = [prev.players[i]!.at, cur.players[i]!.at];
    const far = Math.hypot(mix(prev.ballAt.x - p.x, cur.ballAt.x - q.x, alpha), mix(prev.ballAt.y - p.y, cur.ballAt.y - q.y, alpha));
    return smooth((far - REACH_M) / REACH_M);
  }

  /** A lob can drift across the ring. Keep the takeoff shoulder and turn
   * towards the recorded release line on the way up. It survives a seek
   * into the landing even after the original gather has gone away. */
  private rimTurn(face: Facing, show: Show): number {
    const s = this.ctx.snap;
    const from = show.part === 'air' && s.ball.kind === 'shot' ? s.ball.at
      : show.part === 'after' ? this.moments.makeAt : undefined;
    if (!from) return 0;
    const h = hoopOf(s.players[show.who]!.side);
    const line = headingToScreen(h.x - from.x, h.y - from.y, this.vec);
    this.turned.view = 'front';
    this.turned.left = line.x < 0;
    const end = faceToward(line.x, line.y, this.turned);
    return (angle(end) - angle(face) + 9) % 6 - 3;
  }

  /** Carry a dunker over to the ring and bring him down on it, the ball (and then his hand) at the rim. */
  private toRim(i: number, now: HoopsSnapshot, pick: AnimPick, turnToRim: number, grip: number): void {
    const b = this.bodies[i]!;
    const show = pick.show;
    const flop = show?.part === 'flop';
    const after = show?.part === 'after' || flop;
    const side = now.players[i]!.side;
    const hoop = hoopOf(side);
    courtToWorld(hoop.x, hoop.y, 0, this.pt);
    // In the air he is on his way to the slam; on the ring it is the picture he shows that hangs from it.
    const a = this.asked;
    a.view = b.facing.view;
    a.left = b.facing.left;
    if (turnToRim) spun(a, turnToRim);
    if (after) {
      // Keep the landing spot on the release line while he turns his
      // shoulders to the passer. His feet cannot jump across the hoop.
      a.anim = 'dunkHang';
      a.frame = pick.anim === 'dunkHang' ? Math.min(pick.frame, RING_FRAME) : RING_FRAME;
      if (pick.anim === 'dunkHang' && pick.yaw) spun(a, pick.yaw);
    } else {
      const style = show?.style ?? (pick.landing ? this.moments.style : 'tomahawk');
      a.anim = STYLES[style].anim;
      a.frame = FRAMES[a.anim] - 1;
      spun(a, yawAt(style, 1));
    }
    // During a live finish his actual hands move from the release
    // pose onto the bent rim. A cold seek has the same pose as playback.
    const hang = show?.quick ? FINISH.hang : SHOW.hang;
    const hanging = show?.part === 'after' && !now.reel && !now.exhibition && show.s < hang;
    const points: Anchors = hooperAnchors(b.hooper.look, hanging ? b.picture : a);
    const at = after ? points.nearHand : points.ball;
    let reach = at.x * HOOPER_SCALE;
    let wrist = at.y;
    if (hanging && show.style === 'legs') {
      // He finishes in the far hand. Share the weight as the other
      // hand comes overhead so his feet stay under him on release.
      const weight = smooth((show.s / hang - 0.5) / 0.3);
      reach = mix(points.farHand.x * HOOPER_SCALE, reach, weight);
      wrist = mix(points.farHand.y, wrist, weight);
    }
    if (grip < 1) {
      // The neutral catch and the final hand can be on opposite sides
      // of the rim. Carry the body across instead of jumping there.
      a.view = b.facing.view;
      a.left = b.facing.left;
      a.anim = STYLES.tomahawk.anim;
      a.frame = FRAMES[a.anim] - 1;
      reach = mix(hooperAnchors(b.hooper.look, a).ball.x * HOOPER_SCALE, reach, smooth(grip));
    }
    // He comes at it from his own end: up the screen of the near hoop, down the screen of the far one.
    const ground = this.pt.y - attackDir(side) * Math.abs(reach) * 0.5;
    const above = hanging ? 2 - ringBend(show.s, hang, this.calm) * LIFT_PX : after ? 0 : OVER_RIM;
    const up = Math.max(0, ground - this.pt.y + HOOPS.court.rimHeight * LIFT_PX + above + wrist * HOOPER_SCALE);
    b.up = after ? up * pick.slam : mix(b.up, up, pick.slam);
    b.x = mix(b.x, this.pt.x - reach, pick.toRim);
    b.ground = mix(b.ground, ground, pick.toRim);
    if (now.ball.kind === 'shot') {
      b.fell.x = b.x;
      b.fell.ground = b.ground;
      b.fell.up = b.up;
      b.fell.tick = now.ball.t0 + now.ball.ticks;
    } else if (show && (now.reel || now.exhibition || flop) && b.fell.tick === (flop ? this.moments.flopTick : this.moments.makeTick)) {
      // From the hand that put it in to the hand that hangs on: he swings across.
      const w = 1 - smooth(show.s / SWING_S);
      b.x = mix(b.x, b.fell.x, w);
      b.ground = mix(b.ground, b.fell.ground, w);
      b.up = mix(b.up, b.fell.up, w);
    }
  }

  /** The ball in player `i`'s hands in a picture of him, `up` off the floor. */
  private inHands(i: number, anim: HoopsAnim, frame: number, up: number, facing: Facing = this.bodies[i]!.facing, weight?: Weight): Spot {
    const b = this.bodies[i]!;
    const a = this.asked;
    a.anim = anim;
    a.frame = frame;
    a.swipe = anim === 'steal' ? 'pick' : undefined;
    a.view = facing.view;
    a.left = facing.left;
    a.weight = weight;
    const at = hooperAnchors(b.hooper.look, a).ball;
    a.weight = undefined;
    this.hand.x = b.x + at.x * HOOPER_SCALE;
    this.hand.ground = b.ground;
    this.hand.height = up - at.y * HOOPER_SCALE;
    return this.hand;
  }

  /** How a man will be turned once he has the ball: to the hoop he attacks. */
  private onceHeld(i: number, now: HoopsSnapshot, to?: { x: number; y: number }): Facing {
    const p = now.players[i]!;
    const hoop = to ?? hoopOf(p.side);
    const f = this.turned;
    f.view = this.bodies[i]!.facing.view;
    f.left = this.bodies[i]!.facing.left;
    const at = now.takeoff?.id === i ? now.takeoff.at : p.at;
    headingToScreen(hoop.x - at.x, hoop.y - at.y, this.vec);
    return faceToward(this.vec.x, this.vec.y, f);
  }

  /** Keep both grips on the pass line even before the receiver reaches
   * or after the passer turns to run. Matches the live pass and catch. */
  private passFacing(dx: number, dy: number): Facing {
    const d = headingToScreen(dx, dy, this.vec);
    this.turned.view = 'front';
    this.turned.left = d.x < 0;
    return faceToward(d.x, d.y, this.turned);
  }

  /** Ease high arcs under the top of the window. The camera already gives a
   * swat room, so its deflection can start at the fingers without flattening. */
  ballHeight(room: number): number {
    const b = this.ctx.snap.ball;
    if (!this.ball.loose || b.kind === 'toss' || openingTap(this.ctx.snap) || (b.kind === 'loose' && b.t0 === this.moments.blockTick)) return this.ball.height;
    return keepInWindow(this.ball.height, room);
  }

  /** A strip covers half a turn. Tie it to play time so a seek, pause
   * or change of speed always shows the same seams. */
  ballFrame(): number {
    const { time, snap } = this.ctx;
    const f = snap.ball;
    if (this.calm || f.kind === 'held') return 0;
    const age = Math.max(0, Math.min(f.ticks, time - f.t0)) * TICK_S;
    const rate = f.kind === 'shot' ? 3.4 : f.kind === 'pass' ? 2.6 : f.kind === 'loose' ? 4 : 1;
    const frame = Math.floor(age * rate * BALL_TURNS) % BALL_TURNS;
    // Backspin on the projected shot, including across the court.
    return f.kind === 'shot' && f.to.x - f.from.x < f.to.y - f.from.y ? (BALL_TURNS - frame) % BALL_TURNS : frame;
  }

  /** One release point for the deflection and the hand which deflected it. */
  private blockedFrom(): Spot {
    const m = this.moments;
    if (m.blockOop) return this.inHands(m.blockOn, 'lob', 3, SHOW.lob * LIFT_PX);
    if (m.blockRim) return this.inHands(m.blockOn, 'layup', RELEASED.layup! - 1, ANIM.layup * LIFT_PX);
    return this.inHands(m.blockOn, 'jumpShot', RELEASED.jumpShot! - 1, ANIM.jumpShot * LIFT_PX);
  }

  /** Meet the shot where the shooter holds it. Never follow the loose ball down. */
  private swat(): void {
    const { snap, time, moments: m } = this.ctx;
    if (snap.phase !== 'rebound' || snap.ball.kind !== 'loose' || snap.ball.t0 !== m.blockTick || m.blockOn < 0 || m.blockPlayer < 0) return;
    const b = this.bodies[m.blockPlayer]!;
    const p = b.picture;
    if (p.anim !== 'contest') return;
    const contact = blockContact(snap, m.blockTick);
    const since = (time - m.blockTick) * TICK_S - contact;
    // Carry the body through contact, with longer to come back down.
    const weight = smooth(1 - Math.abs(since) / (since < 0 ? contact : 0.18));
    if (!weight) return;
    const at = this.ball.by === m.blockOn ? this.ball : this.blockedFrom();
    // Four drawing texels to a world pixel. Depth and stature change how high
    // the blocker needs to jump. The shot itself is never moved for him.
    const scale = HOOPER_SCALE / 2;
    const arm = hooperPose(b.hooper.look, p.frame === 3 ? p : { ...p, frame: 3 }).farArm;
    const x = CENTRE + (at.x - b.x) * (p.left ? -1 : 1) / scale;
    const y = FLOOR + (at.ground - at.height - b.ground + b.up) / scale;
    // On a short front-on block the ball projects over his eyes. Put the
    // palm outside the face and let the jump carry it to the same release.
    const reachX = p.view === 'front' ? Math.max(x, arm.shoulder[0] + 26) : x;
    const target = swatTarget(arm, reachX, y, WIDTH);
    const up = b.ground + (target.y - FLOOR) * scale - (at.ground - at.height);
    b.up += weight * Math.max(-b.up, Math.min(BLOCK_REACH, up - b.up));
    // Carry the jump across the remaining gap without lengthening the arm.
    // Brushing the side of the ball saves up to two world pixels of
    // sideways travel on that short reach (the ball radius is 3.5).
    const brush = Math.min(8, reachX - x);
    const across = (x + brush - target.x) * scale;
    if (Math.abs(across) > 1) {
      b.x += weight * Math.max(-BLOCK_REACH, Math.min(BLOCK_REACH, across)) * (p.left ? -1 : 1);
      b.away = true;
    }
    if (p.frame === 3) p.swat = target.swat;
  }

  /** A make leaves through the bottom of the mesh. A whistle or the
   * first of two free throws can already be taking it to another player.
   * Start that trip below the net, keeping the same destination and tick. */
  private drop(f: Loose): void {
    const age = Math.max(0, this.ctx.time - f.t0);
    const straight = f.from.x === f.to.x && f.from.y === f.to.y;
    // Match the actual tick count, including a shortened drop in the lab.
    const fall = straight ? f.ticks : Math.min(f.ticks, Math.max(1, HOOPS.inbound.netDrop / TICK_S));
    const through = Math.min(age, fall / 2);
    const travel = clamp01((age - through) / (f.ticks - through));
    const t = straight ? Math.min(age, f.ticks) : through;
    const speed = this.moments.makeDunk ? 2.7 : 1.9;
    const floor = HOOPS.ball.floor * LIFT_PX;
    const height = HOOPS.court.rimHeight * LIFT_PX;
    const down = t * mix(speed, (height - floor) / fall, t / fall);
    const u = reach(travel);
    courtToWorld(mix(f.from.x, f.to.x, u), mix(f.from.y, f.to.y, u), 0, this.pt);
    this.ball.x = this.pt.x;
    this.ball.ground = this.pt.y;
    this.ball.height = straight ? height - down : mix(height - down, floor, travel);
  }

  /** Bend a miss around the ring. Apply the lift after any pull towards the catch. */
  private carom(flight: Loose, miss: HoopsEvent, u: number): number {
    const { snap, time } = this.ctx;
    const dunk = dunkCarom(snap, this.moments);
    const start = dunk ? OVER_RIM : 0.5;
    const kick = dunk || this.moments.missHard ? RIM_RX : RIM_RX * 0.65;
    if (snap.phase === 'over' && snap.tick === miss.tick && miss.at) {
      // No next tick to show the bounce. Freeze on the lip he came from.
      const dx = headingToScreen(miss.at.x - flight.from.x, miss.at.y - flight.from.y, this.vec).x;
      this.ball.x += Math.sign(dx || -attackDir(miss.side)) * RIM_RX;
      return OVER_RIM;
    }
    if (snap.phase === 'interval') {
      // Use the bounce's own duration, even on the long trip to the sideline.
      u = (time - flight.t0) * TICK_S / HOOPS.rebound.caromTime;
      if (u >= ANIM.reboundTake) return 0;
      if (flight.t0 > miss.tick) {
        // The new flight starts partway down the old one. Recover its
        // direction from that point, then arc over the lip as it turns.
        const h = hoopOf(miss.side);
        const elapsed = (flight.t0 - miss.tick) * TICK_S / HOOPS.rebound.caromTime;
        const dx = headingToScreen(flight.from.x - h.x, flight.from.y - h.y, this.vec).x / elapsed;
        const rim = courtToWorld(h.x, h.y, 0, this.pt);
        const x = rim.x + dx * (elapsed + u) + rimCurl(dx, elapsed + u);
        this.ball.x = mix(x, this.ball.x, smooth(u / ANIM.reboundBy));
        return rimLift(u, rimLift(elapsed, start, kick), AT_RIM.px);
      }
    }
    const { x: dx, y: dy } = headingToScreen(flight.to.x - flight.from.x, flight.to.y - flight.from.y, this.vec);
    // A first free throw returns quickly to the lane. A long rebound
    // crossing behind the net takes more time to clear the cords.
    this.ball.x += rimCurl(dx, u, dunk ? 0.6 : snap.phase === 'free-throw' && dy >= 0 ? 0.44 : 0.69);
    const lift = rimLift(u, start, kick);
    if (dunk || u >= ANIM.reboundBy) return lift;
    // A steep projection can already be below the ring as it leaves.
    // Keep the centre over the iron until it has passed the outside edge.
    const hoop = hoopOf(miss.side);
    const ring = courtToWorld(hoop.x, hoop.y, HOOPS.court.rimHeight, this.pt);
    const inside = smooth((RIM_RX + 2 - Math.abs(this.ball.x - ring.x)) / 2);
    const drop = this.ball.ground - this.ball.height - lift - ring.y;
    return lift + inside * Math.max(0, drop + 0.5);
  }

  /** A reaching hand can pull the bounce back across the net in this projection. */
  private catchCarom(miss: HoopsEvent, hands: Spot, player: StageBody, cur: HoopsSnapshot, ticks: number, u: number, near: number): void {
    const ball = this.ball;
    const hoop = hoopOf(miss.side);
    const ring = courtToWorld(hoop.x, hoop.y, HOOPS.court.rimHeight, this.pt);
    const bend = Math.ceil(ANIM.reboundBy * ticks);
    const turn = bend / ticks;
    const travel = (u - turn) / (ANIM.reboundTake - turn);
    const high = hands.height - player.up + ANIM.rebound * LIFT_PX;
    const below = smooth((hands.ground - high - ring.y) / OVER_RIM);
    const span = RIM_RX + 2 * OVER_RIM;
    const under = below * smooth((span - Math.abs(hands.x - ring.x)) / OVER_RIM);
    const side = ball.x < ring.x ? -1 : 1;
    ball.x = mix(ball.x, hands.x, mix(near, reach(travel), under));

    // Use the same take-off step for every frame, even when seeking.
    // Estimate the raised grip a stride ahead. Choosing by the ball's
    // current height instead could switch routes in the middle of a catch.
    const from = cur.reboundApproach?.[bend - 1];
    const to = cur.reboundApproach?.[bend];
    let round = false;
    if (from && to) {
      const feet = courtToWorld(to.x + 1.5 * (to.x - from.x), to.y + 1.5 * (to.y - from.y), 0, this.vec);
      round = feet.y - high >= ring.y + RIM_RX / 2 && Math.abs(feet.x + hands.x - player.x - ring.x) < span;
    }
    if (round) {
      // Go out to the lip, drop past the net and only then turn in.
      const outside = smooth(u * ticks - (bend - 1)) * smooth((1 - travel) / 0.8);
      ball.x += outside * side * Math.max(0, RIM_RX + 0.5 - side * (ball.x - ring.x));
    }
    const drop = ball.ground - ball.height - ring.y;
    const margin = mix(2 * OVER_RIM, OVER_RIM / 2, under);
    const across = smooth((RIM_RX + margin - Math.abs(ball.x - ring.x)) / margin);
    const over = drop - across * Math.max(0, drop + 0.5);
    const path = round ? mix(over, Math.max(RIM_RX + 1, drop), smooth(3 * travel)) : over;
    ball.height += drop - path;
  }

  /** A late board stays separate until the award. Use the same
   * open and closed grip, including the last stride on a seek. */
  private floorCatch(f: Loose, cur: HoopsSnapshot, alpha: number, near: number): void {
    const { time, snap } = this.ctx;
    const down = time - f.t0 - f.ticks;
    const o = this.ball;
    if (down >= 0) {
      // The next snapshot could already have it at chest height.
      const spot = courtToWorld(f.to.x, f.to.y, 0, this.pt);
      o.x = spot.x;
      o.ground = spot.y;
      o.height = HOOPS.ball.floor * LIFT_PX;
    }
    // A teammate already at the spot can take a long chase. Leave
    // the ball on the floor until someone actually has it.
    const wait = down * TICK_S - HOOPS.rebound.gatherBy;
    if (wait > -0.3 && near && snap.players.some((mate, i) => i !== f.chaser
        && mate.side === snap.players[f.chaser]!.side && dist(mate.at, f.to) <= HOOPS.rebound.reach)) {
      near *= 1 - smooth((wait + 0.3) / 0.25);
    }
    const d = headingToScreen(f.from.x - f.to.x, f.from.y - f.to.y, this.vec);
    this.turned.view = 'front';
    this.turned.left = d.x < 0;
    const facing = faceToward(d.x, d.y, this.turned);
    const frame = FRAMES.rebound - 1;
    if (near) easeTo(o, this.inHands(f.chaser, 'rebound', frame, 0, facing, COLLECT), near);
    if (cur.tick !== this.moments.reboundTick) return;
    if (cur.ball.kind === 'loose') {
      // An over-the-back whistle sends it to the official on this tick.
      const from = courtToWorld(cur.ball.from.x, cur.ball.from.y, 0, this.pt);
      easeTo(o, { x: from.x, ground: from.y, height: cur.ball.fromLift * LIFT_PX }, alpha);
    } else if (cur.ball.kind === 'held') {
      const grip = cur.tick > f.t0 + f.ticks ? COLLECT : undefined;
      easeTo(o, this.inHands(cur.ball.by, 'rebound', frame, 0, facing, grip), alpha);
    }
  }

  private placeBall(prev: HoopsSnapshot, cur: HoopsSnapshot, alpha: number, dt: number, jumped: boolean): void {
    const o = this.ball;
    const was = this.was;
    was.x = o.x;
    was.ground = o.ground;
    was.height = o.height;
    const time = this.ctx.time;
    if (o.by >= 0) {
      const b = this.bodies[o.by]!;
      const a = hooperAnchors(b.hooper.look, b.picture);
      // If the action cannot draw it, keep the separate sprite on his fingers.
      o.loose = !holding(b.picture);
      const at = o.loose ? a.farHand : a.ball;
      o.x = b.x + at.x * HOOPER_SCALE;
      o.ground = b.ground;
      o.height = b.up - at.y * HOOPER_SCALE;
      if (b.roll) {
        // Round with him, about his middle.
        const r = (b.roll * Math.PI) / 180;
        const [dx, dy] = [at.x * HOOPER_SCALE, at.y * HOOPER_SCALE + MIDDLE];
        o.x = b.x + dx * Math.cos(r) - dy * Math.sin(r);
        o.height = b.up + MIDDLE - (dx * Math.sin(r) + dy * Math.cos(r));
      }
      o.depth = b.ground + 0.01;
      this.path = NaN;
      return;
    }
    o.loose = true;
    const now = this.ctx.snap;
    const flight = now.ball;
    // Which way the men at its ends are turned: the path bends to their hands.
    let ends = 0;
    let joined = false;
    if (flight.kind === 'toss' || (flight.kind === 'pass' && openingTap(now))) {
      // The toss and the first pass share one endpoint, even on a seek.
      // Do not blend towards the simulated chest-height pass or wind it up.
      const centre = courtToWorld(HOOPS.court.length / 2, HOOPS.court.width / 2, 0, this.pt);
      const elapsed = progress(flight, time);
      o.x = centre.x;
      o.ground = centre.y;
      if (flight.kind === 'toss') {
        o.height = arcLift(HOOPS.ball.catchLift, HOOPS.tip.peak, 1.3, elapsed) * LIFT_PX;
      } else {
        const to = flight.receiver;
        const hand = this.inHands(to, 'hold', 0, 0, this.onceHeld(to, now));
        // Looking across the circle, the nearer tap drops between the
        // jumper and guard. The other travels over two heads before it
        // turns down. Scale the horizontal bend to the actual grip.
        // Roll off the fingers over the first displayed frames.
        const tap = tipTime(elapsed);
        const u = tap * (1 - (1 - tap) ** 4);
        const across = u * (1 - u);
        const far = now.players[to]!.side === 'away';
        const bend = far ? (1 - u) * (3 * u - 0.25) : -0.5;
        const arc = far ? 27 - 17 * u * u : 4.5 * (1 - u);
        o.x = mix(o.x, hand.x, u + across * bend);
        o.ground = mix(o.ground, hand.ground, u);
        o.height = arcLift(HOOPS.tip.peak * LIFT_PX, hand.height, arc, u);
      }
      joined = true;
    } else if (flight.kind === 'pass') {
      const u = passShown(flight, time);
      this.fly(now, u);
      const dx = flight.to.x - flight.from.x, dy = flight.to.y - flight.from.y;
      const from = this.passFacing(dx, dy);
      this.pull(now, 0, this.inHands(flight.passer, 'pass', RELEASED.pass! - 1, 0, from), (1 - u) ** 2);
      const to = flight.fate === 'complete' ? flight.receiver : flight.by;
      ends = turn(from);
      if (to !== null) {
        const near = flight.lob ? u * u : smooth((u - 0.55) / 0.45);
        if (flight.lob && flight.fate === 'complete') {
          // Up over everyone, to the hands of a man already in the air.
          const f = this.onceHeld(to, now);
          ends = ends * 6 + turn(f);
          this.pull(now, 1, this.inHands(to, 'lob', 1, SHOW.lob * LIFT_PX, f), near);
          this.ball.height += 4 * SHOW.lobArc * LIFT_PX * u * (1 - u);
        } else if (flight.fate === 'complete' && flight.setup) {
          const f = this.passFacing(-dx, -dy);
          ends = ends * 6 + turn(f);
          this.pull(now, 1, this.inHands(to, 'receive', GATHERED.receive!, 0, f), near);
        } else if (flight.fate === 'complete') {
          const f = this.onceHeld(to, now);
          ends = ends * 6 + turn(f);
          this.pull(now, 1, this.inHands(to, 'hold', 0, 0, f), near);
        } else if (canPickOff(now)) {
          ends = ends * 6 + turn(this.bodies[to]!.facing);
          this.pull(now, 1, this.inHands(to, 'steal', 0, 0), near);
        } else if (flight.lob) {
          // A broken-up lob starts its loose path at chest height. The
          // nominal flight would end at the rim, a full 30 px above it.
          this.ball.height -= (HOOPS.court.rimHeight - HOOPS.ball.catchLift) * LIFT_PX * u;
        }
      }
    } else if (flight.kind === 'shot') {
      const u = shotShown(now, time);
      this.fly(now, u);
      const rim = flight.zone === 'rim';
      const from = rim ? this.inHands(flight.shooter, 'layup', RELEASED.layup! - 1, (flight.oop ? SHOW.lob : ANIM.layup * 0.5) * LIFT_PX) : this.inHands(flight.shooter, 'jumpShot', RELEASED.jumpShot! - 1, ANIM.jumpShot * LIFT_PX);
      this.pull(now, 0, from, (1 - u) ** 2);
      ends = turn(this.bodies[flight.shooter]!.facing);
    } else {
      courtToWorld(mix(prev.ballAt.x, cur.ballAt.x, alpha), mix(prev.ballAt.y, cur.ballAt.y, alpha), 0, this.pt);
      o.x = this.pt.x;
      o.ground = this.pt.y;
      o.height = mix(prev.ballLift, cur.ballLift, alpha) * LIFT_PX;
      const m = this.moments;
      if (flight.kind === 'loose') {
        const blocked = m.blockTick === flight.t0 && m.blockOn >= 0;
        const made = m.makeTick === flight.t0 && time >= flight.t0 && flight.fromLift === HOOPS.court.rimHeight;
        if (made) this.drop(flight);
        const offRing = rimCarom(now, m);
        const guided = made || (!!offRing && now.phase === 'free-throw');
        const tap = now.phase === 'free-throw' && (made ? m.makePlayer : offRing?.player);
        const back = typeof tap === 'number' && tap !== flight.chaser ? now.players[tap]?.at : undefined;
        const u = (time - flight.t0) / flight.ticks;
        const lift = offRing ? this.carom(flight, offRing, u) : 0;
        let catchUp = smooth(u / ANIM.reboundTake);
        if (blocked) {
          // Start at the fingertips. Accelerate over one tick, then travel
          // towards the landing or an earlier catch on the same clock.
          const hit = blockContact(now, flight.t0) / TICK_S;
          const free = Math.max(0, time - flight.t0 - hit);
          const travel = free < 1 ? free * free / 2 : free - 0.5;
          const w = (1 - clamp01(travel / (flight.ticks - hit - 0.5))) ** 2;
          catchUp = clamp01(travel / (flight.ticks * ANIM.reboundTake - hit - 0.5));
          const h = this.blockedFrom();
          o.x = mix(o.x, h.x, w);
          o.ground = mix(o.ground, h.ground, w);
          o.height = mix(o.height, h.height, w);
        }
        // Into the hands going up for it, or down to it on the floor.
        const c = this.bodies[flight.chaser]!;
        const p = now.players[flight.chaser]!.at;
        const up = c.motion.boarding;
        ends = turn(c.facing) * 2 + (up ? 1 : 0);
        // A straight drop at the chaser's feet would go through the
        // back of his head. Let it fall just outside the reaching shoulder.
        const r = now.looseReach;
        const side = r?.start === flight.t0 && r.player === flight.chaser ? (r.dx < r.dy ? -1 : 1) : 0;
        const outside = side * 10 * 4 * u * (1 - clamp01(u));
        o.x += outside;
        const weight = c.picture.weight;
        if (r && (weight?.move === 'dive' || weight?.move === 'scoop')) {
          const { move } = weight;
          // Follow the actual drop right to the floor. Interpolating to the
          // next held snapshot would lift it back to the chest before contact.
          const at = ballPlace(flight, time, nobody);
          courtToWorld(at.at.x, at.at.y, 0, this.pt);
          const progress = smooth((u - 0.65) / 0.35);
          // Use the interpolated feet here too. A hard step at a tick
          // boundary would pull the ball across the open fingers.
          const feet = worldToCourt(c.x, c.ground, this.vec);
          const distance = Math.hypot(feet.x - flight.to.x, feet.y - flight.to.y);
          const close = progress * smooth((REACH_M - distance) / (REACH_M - HOOPS.loose.reach));
          const hand = hooperAnchors(c.hooper.look, { ...c.picture, weight: { move, beat: PICKUP.grip } }).ball;
          o.x = mix(this.pt.x + outside, c.x + hand.x * HOOPER_SCALE, close);
          o.ground = mix(this.pt.y, c.ground, close);
          o.height = mix(at.lift * LIFT_PX, -hand.y * HOOPER_SCALE, close);
          // Follow the projected drop, including when it crosses his
          // body. Keep the approach on the same side after a seek.
          const start = ballPlace(flight, Math.max(r.start, flight.t0 + flight.ticks / 2), nobody);
          courtToWorld(start.at.x - flight.to.x + r.dx, start.at.y - flight.to.y + r.dy, start.lift, this.pt);
          const sign = c.picture.left ? -1 : 1;
          const texels = (px: number) => 2 * Math.round(px * 2);
          const from = texels((this.pt.x + side * 10) * sign);
          const high = texels(this.pt.y);
          // Allow for the sideways drift during the reach. A vertical
          // tip already has its own path around the shoulder.
          courtToWorld(r.dx, r.dy, 0, this.pt);
          const lane = side ? from : mix(from, texels(this.pt.x * sign), 0.25);
          weight.approach = [
            CENTRE + lane, FLOOR + high,
            CENTRE + texels((o.x - c.x) * sign), FLOOR + texels(o.ground - o.height - c.ground + c.up),
          ];
          o.depth = o.ground + 0.5;
          this.path = NaN;
          return;
        }
        if (offRing && up) {
          // Start bending the path when he first gets within reach.
          // The same approach is available on a seek and in live play.
          const close = now.reboundApproach!.findIndex(at => dist(at, flight.to) < ANIM.reboundM);
          // A player going back up for his own miss needs his feet first.
          const plant = offRing.player === flight.chaser && dunkCarom(now, m) ? ANIM.rimLand / TICK_S : 0;
          const arrival = Math.max(close, plant) / flight.ticks;
          catchUp = reach((u - arrival) / (ANIM.reboundTake - arrival));
        }
        // Approach the final two-handed grip from the incoming side.
        // The ball is still separate while his hands are open.
        const late = this.ctx.lateRebound;
        const low = late === 'floor' && u >= 0.5;
        let near = 0;
        // A break sends it to the sideline for another loose-ball
        // flight. No one has caught it yet.
        if (now.phase === 'interval') near = 0;
        else if (up) near = catchUp;
        else if (low || guided) {
          const a = prev.players[flight.chaser]!.at, b = cur.players[flight.chaser]!.at;
          const gap = Math.hypot(mix(a.x, b.x, alpha) - flight.to.x, mix(a.y, b.y, alpha) - flight.to.y);
          const reachM = low ? ANIM.reboundM : REACH_M;
          const collect = low ? HOOPS.rebound.reach : HOOPS.inbound.reach;
          near = smooth((u - 0.5) * 2) * smooth((reachM - gap) / (reachM - collect));
        } else if (!late && u >= 0.5) {
          near = smooth((1 - Math.hypot(now.ballAt.x - p.x, now.ballAt.y - p.y) / REACH_M) * 1.6) * smooth((u - 0.5) * 2);
        }
        // The path already joins the release. A distant chaser turning
        // before he influences it cannot cut it short.
        joined = made || !!offRing || low || prev.phase === 'interval' || (blocked && (!near || Number.isNaN(this.path)));
        if (low) this.floorCatch(flight, cur, alpha, near);
        else {
          const h = up
            ? this.inHands(flight.chaser, 'rebound', GATHERED.rebound! - 1, c.up)
            : back ? this.inHands(flight.chaser, 'pass', 1, 0, this.onceHeld(flight.chaser, now, back))
            : this.inHands(flight.chaser, 'hold', 0, c.up, guided ? this.onceHeld(flight.chaser, now) : undefined);
          // Discard any residual slide off the ring when aiming the return.
          if (guided && c.slipping) {
            h.x -= c.slip.x;
            h.ground -= c.slip.ground;
          }
          o.ground = mix(o.ground, h.ground, near);
          o.height = mix(o.height, h.height, near) + lift;
          if (offRing && up) this.catchCarom(offRing, h, c, cur, flight.ticks, u, near);
          else o.x = mix(o.x, h.x, near);
        }
        if (flight.t0 === m.reboundTick && prev.phase === 'rebound' && prev.ball.kind === 'loose'
            && time > prev.ball.t0 + prev.ball.ticks) joined = true;
      }
    }
    const path = flight.kind === 'held' ? NaN : (flight.t0 * 4 + (flight.kind === 'pass' ? 0 : flight.kind === 'shot' ? 1 : flight.kind === 'loose' ? 2 : 3)) * 36 + ends;
    this.close(was, path, dt, jumped || joined);
    o.depth = o.ground + 0.5;
    // At a ring, between its back and its front (through the net on a make).
    if (o.height > AT_RIM.lift * LIFT_PX || (flight.kind === 'loose' && this.moments.makeTick === flight.t0 && time - flight.t0 <= 5))
      for (const dir of [1, -1] as const) {
        const h = hoopAt(dir);
        courtToWorld(h.x, h.y, 0, this.pt);
        if (Math.hypot(o.x - this.pt.x, o.ground - this.pt.y) < AT_RIM.px) o.depth = Math.round(this.pt.y);
      }
  }

  /** Carry the ball on from where it was when its path is cut, and close the gap over the next few frames. */
  private close(was: Spot, path: number, dt: number, jumped: boolean): void {
    const { ball: o, gap } = this;
    if (jumped) gap.x = gap.ground = gap.height = 0;
    else if (path !== this.path) {
      gap.x = was.x - o.x;
      gap.ground = was.ground - o.ground;
      gap.height = was.height - o.height;
      if (Math.hypot(gap.x, gap.ground - gap.height) > GAP_MOST) gap.x = gap.ground = gap.height = 0;
    }
    this.path = path;
    const left = Math.exp(-dt * CLOSE_RATE);
    gap.x *= left;
    gap.ground *= left;
    gap.height *= left;
    o.x += gap.x;
    o.ground += gap.ground;
    o.height = Math.max(0, o.height + gap.height);
  }

  /** The sim's own flight, `u` of the way along. */
  private fly(now: HoopsSnapshot, u: number): void {
    const f = now.ball;
    if (f.kind !== 'pass' && f.kind !== 'shot') return;
    const at = ballPlace(f, f.t0 + u * f.ticks, nobody);
    courtToWorld(at.at.x, at.at.y, 0, this.pt);
    this.ball.x = this.pt.x;
    this.ball.ground = this.pt.y;
    this.ball.height = at.lift * LIFT_PX;
  }

  /** Bend the flight so that its end `end` (0 the start, 1 the finish) is at `to`, by `w`. */
  private pull(now: HoopsSnapshot, end: 0 | 1, to: Spot, w: number): void {
    const f = now.ball;
    if (w <= 0 || (f.kind !== 'pass' && f.kind !== 'shot')) return;
    const at = ballPlace(f, f.t0 + end * f.ticks, nobody);
    courtToWorld(at.at.x, at.at.y, 0, this.pt);
    this.ball.x += (to.x - this.pt.x) * w;
    this.ball.ground += (to.ground - this.pt.y) * w;
    this.ball.height += (to.height - at.lift * LIFT_PX) * w;
  }
}

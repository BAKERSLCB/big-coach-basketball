// The positions at a whistle, the switched assignments and the real loose-ball
// approach are all in the snapshot. None of these poses owns a clock or a result.
import { TICK_S } from '../../core/engine';
import { dist, lerp, type Vec } from '../../core/vec';
import { HOOPS } from '../knobs';
import type { HoopsSnapshot } from '../snapshot';
import type { AnimContext, AnimPick } from './anim';
import { PICKUP, type Weight } from './art/hooper/picture';
import { courtToWorld, FIGURE_ART_PX } from './layout';
import type { StageBody } from './stage';
import { SHOW } from './show/choreo';

const BODY_M = 1.2;
const LOB_M = 1.55;
const CHARGE_TICKS = 13;
const clamp = (u: number) => Math.max(0, Math.min(1, u));

/** Lift and release belong to the normal shot. Only the stance changes on a real hit. */
function whistle(i: number, s: HoopsSnapshot, time: number, pick: AnimPick): Weight | undefined {
  const hit = s.impact!;
  const { by, on, kind, tick, dx, dy } = hit;
  if (i !== by && i !== on) return;
  const b = s.ball;
  const age = (time - tick) * TICK_S;
  const lob = b.kind === 'shot' ? b.oop : pick.show?.oop ?? pick.landing?.oop;
  if (age < 0 || Math.hypot(dx, dy) > (lob ? LOB_M : BODY_M) ||
      s.players[by]!.man !== hit.byMan || s.players[on]!.man !== hit.onMan) return;

  if (kind === 'shooting') {
    if (s.phase === 'shot' && b.kind === 'shot' && b.fouled && b.t0 === tick) {
      if (b.shooter !== on || s.challenge?.defender !== by || s.challenge.blocked) return;
      if (i === by) {
        if (pick.challenge) return { move: 'brace', beat: age < 0.15 ? 0 : age < 0.32 ? 1 : 2 };
        return;
      }
      if (pick.show) return pick.show.part === 'air' && age < 0.3 ? { move: 'finish', beat: age < 0.2 ? 0 : 1 } : undefined;
      if (pick.ball || age > 0.7) return;
      const land = b.oop ? 0.5 : b.zone === 'rim' ? 0.6 : 0.4;
      return { move: 'finish', beat: age < 0.2 ? 0 : age < land - 0.1 ? 1 : age < land ? 2 : 3 };
    }
    if (i !== on || s.phase !== 'free-throw' || b.kind !== 'loose' || b.chaser !== i) return;
    if (pick.landing) {
      if (time - b.t0 < 1) return; // The first empty grip still belongs to the dunker.
      return { move: 'finish', beat: pick.slam > 0 ? 2 : time - b.t0 < 4 ? 3 : 4 };
    }
    if (pick.show) {
      const t = pick.show.s;
      if (pick.show.part === 'after' && t >= SHOW.hang && t < SHOW.up) {
        return { move: 'finish', beat: t < SHOW.land ? 2 : t < 0.75 ? 3 : 4 };
      }
    } else if (age < 0.77) return { move: 'finish', beat: age < 0.67 ? 3 : 4 };
    return;
  }
  if (b.kind !== 'loose' || b.t0 !== tick || (s.phase !== 'inbound' && s.phase !== 'free-throw')) return;
  // A man sent to fetch the ball has only the initial brace. A man going
  // off can finish the fall while still here, never after changing places.
  if (kind === 'charge' && i === on && b.chaser !== i && time - tick < CHARGE_TICKS) {
    return { move: 'charge', beat: Math.floor(time - tick) };
  }
  if (age >= 0.3) return;
  const drives = kind === 'charge' ? i === by : i === on;
  return { move: drives ? 'shoulder' : 'resist', beat: age < 0.1 ? 0 : age < 0.2 ? 1 : 2 };
}

function pickup(i: number, s: HoopsSnapshot, time: number): Weight | undefined {
  const r = s.looseReach!;
  const b = s.ball;
  const p = s.players[i]!;
  if (r.player !== i || r.man !== p.man || time < r.start) return;
  const gap = Math.hypot(r.dx, r.dy);
  const move = gap > 1.3 && r.closing > 2.3 ? 'dive' : 'scoop';
  if (b.kind === 'loose' && s.phase === 'loose' && b.chaser === i && p.job === 'chase') {
    if (time - b.t0 < b.ticks / 2) return;
    // Both requirements matter. He can get there early, or have several
    // more strides to run after the ball has stopped bouncing.
    const remaining = dist(p.at, b.to);
    const chase = clamp((gap - remaining) / Math.max(0.1, gap - HOOPS.loose.reach));
    const drop = clamp(1 - (b.t0 + b.ticks - time - 1) / 5);
    const u = Math.min(drop, move === 'dive' ? chase : 1);
    // The last open hand is only for the final tick, once both player
    // and ball have arrived. A turn back to the ball can delay the catch.
    const near = drop >= 1 && remaining <= HOOPS.loose.reach;
    return { move, beat: near ? PICKUP.grip - 1 : Math.min(PICKUP.grip - 2, Math.round(u * (PICKUP.grip - 1))) };
  }
  // If the horn beats him to his feet, keep the ball low in the
  // hands that secured it. Only the other winners can raise both arms.
  if (b.kind !== 'held' || b.by !== i || b.dribbling || r.caught === undefined ||
      (p.job !== 'chase' && p.job !== 'handle') || !['half-court', 'bring-up', 'fast-break', 'over'].includes(s.phase)) return;
  const beat = PICKUP.grip + Math.floor(time - r.caught);
  if (beat < PICKUP.grip || beat > PICKUP.last) return;
  return { move, beat };
}

/** Use the last held tick to finish a quick gather. A first bounce starts
 * low. A pass needs the chest-high grip and a turn towards the receiver.
 * The new action owns its first frame, even one tick after a dive. */
export function finishPickup(pick: AnimPick, next: HoopsSnapshot, alpha: number): void {
  const w = pick.weight;
  if (w?.move !== 'dive' && w?.move !== 'scoop') return;
  if (next.phase !== 'shot' && next.ball.kind === 'held' && !next.ball.dribbling) return;
  const outlet = next.ball.kind === 'pass';
  const to = outlet ? PICKUP.last + 1 : PICKUP.up;
  if (w.beat < to) w.beat = Math.min(PICKUP.last, Math.round((w.beat + (to - w.beat) * alpha) * 2) / 2);
  if (outlet && w.beat >= PICKUP.up) pick.faceHoop = null;
}

export function contactWeight(i: number, ctx: AnimContext, pick: AnimPick): Weight | undefined {
  const { snap: s, time } = ctx;
  if (s.exhibition || pick.swipe || pick.seal || pick.recovery !== undefined) return;
  if (s.impact) return whistle(i, s, time, pick);
  if (s.looseReach) {
    const reach = pickup(i, s, time);
    if (reach) return reach;
  }
  if (pick.anim === 'rebound' && ctx.lateRebound === 'floor') {
    if (s.ball.kind === 'loose') return { move: 'collect', beat: 0 };
    if (s.ball.kind === 'held') {
      return { move: 'collect', beat: Math.min(4, Math.round(time - ctx.moments.reboundTick)) };
    }
  }
  const mark = s.pressureMark;
  if (mark === undefined) return;
  const b = s.ball;
  const claim = b.kind === 'held' ? b.by : b.kind === 'loose' ? b.chaser : -1;
  if (i !== claim && i !== mark) return;
  const p = s.players[claim], d = s.players[mark];
  if (!p || !d || p.side === d.side || dist(p.at, d.at) > BODY_M) return;
  if (s.phase === 'half-court' && b.kind === 'held' && b.dribbling && p.job === 'post' && d.job === 'guard') {
    const beat = Math.floor(time / 3) % 4;
    return { move: i === claim ? 'post' : 'resist', beat: beat === 3 ? 1 : beat };
  }
  if (s.phase === 'rebound' && b.kind === 'loose' && p.job === 'chase' &&
      (d.job === 'crash' || d.job === 'box-out') && ctx.moments.blockTick !== b.t0) {
    const u = (time - b.t0) / b.ticks;
    if (u < 0.65 || u >= 1 || ctx.boarder !== claim) return;
    if (i === claim && (pick.anim !== 'rebound' || !pick.ball)) return;
    return { move: i === claim ? 'board' : 'give', beat: u < 0.76 ? 0 : u < 0.9 ? 1 : 2 };
  }
  return;
}

/** Hold the line of contact through the turn, including a cold seek into the fall. */
export function contactLine(i: number, s: HoopsSnapshot, weight: Weight, out: Vec): boolean {
  const { move } = weight;
  const hit = s.impact;
  if (hit && (move === 'charge' || move === 'resist' || move === 'shoulder')) {
    // The post player has his back to the man pushing him.
    const sign = hit.by === i || hit.kind === 'post' ? 1 : -1;
    out.x = sign * hit.dx;
    out.y = sign * hit.dy;
  } else if (s.looseReach && (move === 'dive' || move === 'scoop') && weight.beat < PICKUP.up) {
    out.x = s.looseReach.dx;
    out.y = s.looseReach.dy;
  } else if ((move === 'post' || move === 'resist' || move === 'give') && s.pressureMark !== undefined) {
    const b = s.ball;
    const p = s.players[b.kind === 'held' ? b.by : b.kind === 'loose' ? b.chaser : -1]!;
    const d = s.players[s.pressureMark]!;
    out.x = p.at.x - d.at.x;
    out.y = p.at.y - d.at.y;
  } else return false;
  return true;
}

function chargePlant(s: HoopsSnapshot, time: number): Vec | undefined {
  const hit = s.impact!;
  if (!hit.plant) return;
  const skid = 0.3 * (1 - (1 - clamp((time - hit.tick) / 5)) ** 2) / Math.max(0.2, Math.hypot(hit.dx, hit.dy));
  return { x: hit.plant.x + hit.dx * skid, y: hit.plant.y + hit.dy * skid };
}

/** The reserve can get up while the defender is still on the floor.
 * His court spot is already running away, so ease into that stride as
 * he pushes off. The table walk limits each step towards this target. */
export function departingCharge(s: HoopsSnapshot, man: number): Vec | undefined {
  const hit = s.impact;
  if (hit?.kind !== 'charge' || hit.onMan !== man || s.tick - hit.tick > CHARGE_TICKS ||
      s.exhibition || (s.phase !== 'inbound' && s.phase !== 'free-throw') ||
      s.ball.kind !== 'loose' || s.ball.chaser === hit.on || s.ball.t0 !== hit.tick ||
      s.players[hit.by]!.man !== hit.byMan || s.players[hit.on]!.man !== man || Math.hypot(hit.dx, hit.dy) > BODY_M) return;
  const spot = chargePlant(s, s.tick);
  if (!spot) return;
  const lock = clamp((CHARGE_TICKS - (s.tick - hit.tick)) / 6) ** 3;
  return lerp(s.players[hit.on]!.at, spot, lock);
}

/** The whistle can send him towards the inbound straight away. Keep his
 * catching hand planted until the push off, even on a seek into the fall. */
export function chargeSlide(s: HoopsSnapshot, time: number, body: { x: number; ground: number }): void {
  const plant = chargePlant(s, time);
  if (!plant) return;
  const spot = courtToWorld(plant.x, plant.y);
  const dx = spot.x - body.x, dy = spot.y - body.ground;
  const lock = clamp((CHARGE_TICKS - (time - s.impact!.tick)) / 5);
  body.x += dx * lock;
  body.ground += dy * lock;
}

/** A normal vertical contest can be a whole body below a high lob. On a
 * recorded hit let the defender rise to the shooter's lower body, leaving
 * the ball and the release alone. Use their drawn heights on this frame. */
export function meetLob(s: HoopsSnapshot, time: number, bodies: readonly StageBody[]): void {
  const hit = s.impact;
  if (!hit || hit.kind !== 'shooting' || s.ball.kind !== 'shot' || !s.ball.oop) return;
  const guard = bodies[hit.by]!, shooter = bodies[hit.on]!;
  if (guard.picture.weight?.move !== 'brace') return;
  const age = (time - hit.tick) * TICK_S;
  const u = clamp(1 - Math.abs(age - 0.15) / (age < 0.15 ? 0.15 : 0.25));
  const gap = guard.ground - guard.up - (shooter.ground - shooter.up);
  guard.up += Math.max(0, gap - FIGURE_ART_PX) * u * u * (3 - 2 * u);
}

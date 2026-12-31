// After the last tick the match clock is stopped. The picture gets the existing
// full-time beat, in real seconds. Never put the reserves in the simulation.
import { REEL } from '../highlights/moments';
import { HOOPS } from '../knobs';
import type { HoopsEvent, HoopsSnapshot } from '../snapshot';
import { ANIM, cycleFrame, faceToward } from './anim';
import type { HooperPicture } from './art/hooper/picture';
import { BENCH, type Sitter } from './bench';
import { clearHeight, clearTop, courtToWorld, worldToCourt, type HoopsLayout, type Point, type Rect } from './layout';

interface Runner { man: number; x: number; ground: number; dx: number; dy: number; distance: number; delay: number; left: boolean }
export interface Rush { scorer: number; aim: Point; runners: Runner[] }

// Keep the seat order (and any vacancy), but give them room to raise their
// arms. Try the next row along the sideline when the ten are already there.
function landingSpots(s: HoopsSnapshot, direction: number): Point[] {
  const occupied = s.players.map(p => courtToWorld(p.at.x, p.at.y));
  let best: Point[] = [], clearance = -1;
  for (const inside of [1.6, .8, 2.4, 3.2]) {
    for (const lead of [2.5, 3, 2, 3.5, 1.5, 4, 1]) {
      const row = Array.from({ length: BENCH.seats }, (_, seat) =>
        courtToWorld(HOOPS.court.length / 2 + direction * (lead - 2.1 * seat), HOOPS.court.width - inside));
      let space = Infinity;
      for (const a of row) for (const b of occupied) {
        space = Math.min(space, Math.hypot(a.x - b.x, (a.y - b.y) * .65));
      }
      if (space >= 24) return row;
      if (space > clearance) { best = row; clearance = space; }
    }
  }
  return best;
}

/** Work back from the official margin until it would no longer be a lead.
 * A tie into overtime, a lead since lost or an earlier quarter cannot win it. */
export function benchRush(s: HoopsSnapshot, history: readonly HoopsEvent[], seats: readonly Sitter[], eligible = (_man: number) => true): Rush | null {
  if (!s.finished || s.phase !== 'over' || s.exhibition || s.reel || s.clock.quarter < s.clock.quarters) return null;
  const end = history[history.length - 1];
  if (end?.kind !== 'end' || end.tick !== s.tick || end.quarter !== s.clock.quarter) return null;
  // Runner ticks also count timeouts, foul shots and inbounds. Only the
  // scoreboard can place the confirmed winner inside the final 15 seconds.
  if (!s.goAhead || s.goAhead.game > REEL.lastShots) return null;
  const side = end.side;
  let gap = s.score[side] - s.score[side === 'home' ? 'away' : 'home'];
  if (gap <= 0) return null;
  for (let i = history.length - 2; i >= 0; i--) {
    const e = history[i]!;
    if (e.kind === 'quarter-start') break;
    if (e.kind !== 'make' || !e.points) continue;
    gap += e.side === side ? -e.points : e.points;
    if (gap > 0) continue;
    const scorer = e.man;
    if (e.tick !== s.goAhead.tick || scorer === undefined || s.men[scorer]?.side !== side || !eligible(scorer)) return null;
    // A free throw has no shot location, and its shooter may have been
    // replaced before the horn. Find his current seat, not his former role.
    const spots = landingSpots(s, side === 'home' ? 1 : -1);
    const seat = seats.findIndex(t => t.man === scorer);
    const at = s.players.find(p => p.man === scorer)?.at ?? e.at;
    const aim = seat >= 0 ? spots[seat % BENCH.seats] : at && courtToWorld(at.x, at.y);
    if (!aim) return null;
    const runners: Runner[] = [];
    for (const [index, t] of seats.entries()) {
      const m = s.men[t.man];
      if (!m || m.side !== side || m.place !== null || m.out || m.hurt || !eligible(m.id)) continue;
      // Start wherever his last change left him. Cross the sideline in
      // parallel lanes, then turn towards the man who made the shot.
      const target = spots[index % BENCH.seats]!;
      const dx = target.x - t.x, dy = target.y - t.ground;
      const metres = worldToCourt(dx, dy);
      runners.push({ man: m.id, x: t.x, ground: t.ground, dx, dy,
        distance: Math.hypot(metres.x, metres.y), delay: .08 + .045 * runners.length, left: aim.x < target.x });
    }
    return runners.length ? { scorer, aim, runners } : null;
  }
  return null;
}

const RUN_SECONDS = 1.09;
const BRAKE = .8;

// Share the braking steps between profile, front and a change of shoulder.
// Each view lasts just over 72 ms so it still reads at 15 Hz.
function turnToCheer(p: HooperPicture, left: boolean, t: number): void {
  if (t < BRAKE || (p.view !== 'back' && p.left === left)) return;
  const turn = (t - BRAKE) / (1 - BRAKE);
  if (turn < 1 / 3) {
    if (p.view === 'back') p.view = 'side';
    return;
  }
  p.view = 'front';
  if (p.left !== left) {
    // Keep the torso over the planted foot on both sides of the mirror.
    p.pivot = true;
    if (turn >= 2 / 3) p.left = left;
  }
}

export function rushPose(r: Runner, seconds: number) {
  const t = Math.max(0, Math.min(1, (seconds - r.delay) / RUN_SECONDS));
  // A short push-off and two short steps to brake. Count strides by distance.
  const u = t < .2 ? t * t / .32 : t > BRAKE ? 1 - (1 - t) ** 2 / .32 : (t - .1) / .8;
  const lift = seconds - r.delay - RUN_SECONDS;
  const cheer = lift < .09 ? 0 : lift < .2 ? 2 : r.man % 2 ? 4 : 1;
  const picture: HooperPicture = { anim: 'celebrate', frame: cheer, view: 'front', left: r.left, ball: false, moving: false };
  if (t < 1) {
    picture.anim = t === 0 ? 'idle' : 'run';
    picture.frame = cycleFrame('run', u * r.distance / ANIM.strideM);
    faceToward(r.dx, r.dy, picture);
    turnToCheer(picture, r.left, t);
  }
  return { x: r.x + r.dx * u, ground: r.ground + r.dy * u, picture };
}

/** Ease out just far enough for the landing spots, scorer and ball. */
export function frameRush(l: HoopsLayout, win: Rect, rush: Rush, seconds: number, ball: Point): void {
  const a = Math.max(0, Math.min(1, (seconds - .12) / .68));
  const ease = a * a * (3 - 2 * a);
  const h = clearHeight(l, win);
  let left = Math.min(rush.aim.x, ball.x) - 30, right = Math.max(rush.aim.x, ball.x) + 30;
  let top = Math.min(rush.aim.y - 52, ball.y - 24), bottom = Math.max(rush.aim.y, ball.y) + 18;
  for (const r of rush.runners) {
    const x = r.x + r.dx, y = r.ground + r.dy;
    left = Math.min(left, x - 25);
    right = Math.max(right, x + 25);
    top = Math.min(top, y - 50);
    bottom = Math.max(bottom, y + 10);
  }
  const scale = Math.max(1, (right - left) / win.w, (bottom - top) / h);
  win.x += ease * ((left + right - win.w * scale) / 2 - win.x);
  win.y += ease * ((top + bottom - h * scale) / 2 - clearTop(l, win) * scale - win.y);
  win.w *= 1 + (scale - 1) * ease;
  win.h *= 1 + (scale - 1) * ease;
}

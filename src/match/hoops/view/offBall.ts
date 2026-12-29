// Optional communication, read once per played tick. A cut has no event and can
// span several passes. Keep the same player through one gesture per possession.
import { TICK_S } from '../../core/engine';
import { clamp, dist, dot, lerp, sub } from '../../core/vec';
import { HOOPS } from '../knobs';
import type { HoopsEvent, HoopsPlayerView as Player, HoopsSnapshot as Snap } from '../snapshot';
import { hoopOf } from '../court';
import { ANIM, type Moments } from './anim';
import type { Signal } from './art/hooper/picture';
import { headingToScreen } from './layout';
import { TableWalk } from './tableWalk';
import type { StageBall, StageBody } from './stage';

interface Cue {
  kind: Signal['kind'];
  player: Player;
  target: Player;
  start: number;
}

// undefined = still available this possession, null = already used.
type Slot = Cue | null | undefined;
interface Read {
  snap: Snap;
  request: Slot;
  warning: Slot;
  credit: Slot;
  waiting?: HoopsEvent | undefined;
}

const WINDOW_TICKS = 12;
const WAIT_FOR_SPACE = 16;
const ARM_PX = 24;
const CLEAR_PX = 34;

const onCourt = (s: Snap, p: Player): boolean =>
  s.players[p.id]?.man === p.man && s.men[p.man]?.place === p.id && !s.men[p.man]!.hurt && !s.men[p.man]!.out;
const fresh = (s: Snap, p: Player): boolean => onCourt(s, p) && s.men[p.man]!.legs >= ANIM.tired;
const planted = (prev: Snap, p: Player): boolean => dist(prev.players[p.id]!.at, p.at) < 0.05 * TICK_S;
const nearPick = (s: Snap, p: Player): boolean => p.id === s.screen?.onBig || p.id === s.screen?.onBall;
const aim = (p: Player, target: Player) => headingToScreen(target.at.x - p.at.x, target.at.y - p.at.y);

/** Show the shot wrist back towards the basket, an open hand to the actual
 * partner on the play, or the next defensive assignment. No movement of the feet. */
export function aimResponse(s: Snap, p: Player, b: StageBody, m: Moments): void {
  const r = b.picture.response;
  if (!r || r.kind === 'setback' || r.beat === 7) return;
  const style = b.hooper.look.motion?.reaction;
  let x: number;
  if (style === 'showman' && r.kind === 'score') {
    const hoop = hoopOf(p.side);
    x = headingToScreen(hoop.x - p.at.x, hoop.y - p.at.y).x;
  } else if (style === 'enforcer') {
    const scored = r.kind === 'score';
    const partner = s.players[scored ? m.makeAssist : m.makePlayer];
    if (!partner || partner.side !== p.side || partner.man !== (scored ? m.passerMan : m.scorerMan) || !onCourt(s, partner)) {
      r.hand = 'self';
      return;
    }
    x = aim(p, partner).x;
  } else if (style === 'leader' && s.phase === 'inbound') {
    const slot = s.matchUps[p.side]?.guards.indexOf(p.slot) ?? p.slot;
    const mark = s.players.find(q => q.side !== p.side && q.slot === slot);
    if (!mark) return;
    x = aim(p, mark).x;
  } else return;
  if ((x < 0) !== b.picture.left) r.hand = 'near';
}

function handler(s: Snap): Player | undefined {
  if (s.phase !== 'half-court' || s.ball.kind !== 'held') return;
  const p = s.players[s.ball.by]!;
  return p.side === s.offence && p.job === 'handle' && onCourt(s, p) ? p : undefined;
}

// Reserve the width of a reaching arm, a dribble and the ball itself. A hand
// below the handler can clear him vertically. A falling inbound needs its lane.
function clearOfBall(s: Snap, p: Player): boolean {
  if (s.ball.kind === 'held') {
    const v = aim(p, s.players[s.ball.by]!);
    return Math.abs(v.x) > CLEAR_PX || v.y < -37 || v.y > 27;
  }
  return Math.abs(headingToScreen(s.ballAt.x - p.at.x, s.ballAt.y - p.at.y).x) > CLEAR_PX;
}

// Leave a step of room around the reach before starting. Once the hand is
// up, drop it if another body actually comes between it and the camera.
function roomForArm(s: Snap, p: Player, target: Player, starting = true): boolean {
  const sign = aim(p, target).x < 0 ? -1 : 1;
  const pad = starting ? 6 : 0;
  return !s.players.some(q => {
    if (q.id === p.id) return false;
    const v = aim(p, q);
    return v.y > -pad && v.y < ARM_PX + pad && sign * v.x >= -pad && sign * v.x < ARM_PX + pad;
  });
}

/** Room for the receiver and a clear line from the handler, using the pass's own lane width. */
function space(s: Snap, receiver: Player, handler: Player): number {
  const a = handler.at, b = receiver.at;
  if (dist(a, b) < HOOPS.pass.clearM) return 0;
  const path = sub(b, a);
  let room = Infinity;
  for (const d of s.players) {
    if (d.side === receiver.side) continue;
    const gap = dist(d.at, b);
    if (gap < HOOPS.pass.clearM) return 0;
    room = Math.min(room, gap);
    if (dist(d.at, a) < HOOPS.pass.endM) continue;
    const along = clamp(dot(sub(d.at, a), path) / dot(path, path), 0, 1);
    if (dist(d.at, lerp(a, b, along)) < HOOPS.pass.laneM) return 0;
  }
  return room;
}

function ask(prev: Snap, s: Snap, handler: Player): Slot {
  const pick = s.events.some(e => e.kind === 'screen' && e.to === handler.id);
  if (pick && (!s.screen?.choice || s.screen.user !== handler.id || s.screen.choice === 'over')) return;
  let player: Player | undefined;
  let best = 0;
  for (const p of s.players) {
    if (p.side !== s.offence || p.id === s.screen?.by || p.id === handler.id) continue;
    if (pick ? p.job !== 'space' : p.job !== 'cut' || prev.players[p.id]!.job === 'cut') continue;
    if (!fresh(s, p) || !clearOfBall(s, p) || !roomForArm(s, p, handler)) continue;
    const gap = space(s, p, handler);
    if (gap > best) {
      best = gap;
      player = p;
    }
  }
  // A quick ball reversal can end a cut almost as soon as it starts.
  // Wait for the same cut and handler to last three ticks.
  return player && { kind: pick ? 'call' : 'cut', start: s.tick + (pick ? 0 : 3), player, target: handler };
}

/** A third, planted defender calls out the roller. Neither man in the switch or hedge lets go. */
function warn(prev: Snap, s: Snap, handler: Player): Slot {
  const sc = s.screen;
  if (!sc || sc.user !== handler.id || (sc.choice !== 'switch' && sc.choice !== 'hedge')) return;
  const target = s.players[sc.by]!;
  if (!prev.events.some(e => e.kind === 'screen' && e.player === sc.by && e.man === target.man && e.detail === sc.choice)) return;
  if (target.job !== 'cut' || (sc.choice === 'hedge' && s.players[sc.onBig]!.job !== 'help')) return;
  let player: Player | undefined;
  let nearest = Infinity;
  let clear = false;
  for (const p of s.players) {
    if (p.side === s.offence || p.job !== 'guard' || nearPick(s, p) || !fresh(s, p) || !planted(prev, p) || !clearOfBall(s, p)) continue;
    const gap = dist(p.at, target.at);
    if (gap < ANIM.contestM || !roomForArm(s, p, target)) continue;
    // Prefer a clear profile to pointing through the big man's shoulder.
    const across = Math.abs(aim(p, target).x) > CLEAR_PX;
    if (across === clear ? gap < nearest : across) {
      nearest = gap;
      player = p;
      clear = across;
    }
  }
  return player && { kind: 'warn', start: s.tick + 1, player, target };
}

type FirstBasket = (made: HoopsEvent) => boolean;

// A point reaches farther than the usual thumbs up. A player behind the
// arm can look as though he has just been hit in the face. Check the lift
// as well as the finish, using the last step for the four ticks to full reach.
function clearPoint(prev: Snap, s: Snap, p: Player, target: Player, starting: boolean): boolean {
  const sign = aim(p, target).x < 0 ? -1 : 1;
  const crosses = (x: number, y: number) => x * sign > -5 && x * sign < ARM_PX + 5 && Math.abs(y) < ARM_PX;
  return !s.players.some(q => {
    if (q.id === p.id) return false;
    const v = aim(p, q);
    if (crosses(v.x, v.y)) return true;
    if (!starting) return false;
    const was = aim(prev.players[p.id]!, prev.players[q.id]!);
    return crosses(v.x + 4 * (v.x - was.x), v.y + 4 * (v.y - was.y));
  });
}

/** One clear arm before the inbound. On a first field goal a third player
 * points at the scorer. The scorer and the passer keep their own reactions. */
function credit(prev: Snap, s: Snap, made: HoopsEvent, debut: boolean): Slot {
  if (made.player === undefined || made.side === s.offence || s.ball.kind === 'pass') return;
  const scorer = s.players[made.player]!;
  if (scorer.man !== made.man || !onCourt(s, scorer)) return;
  const target = debut ? scorer : made.assist !== undefined ? s.players[made.assist] : undefined;
  if (!target || (!debut && target.man !== made.assistMan) || !onCourt(s, target)) return;
  let player: Player | undefined;
  let nearest = Infinity;
  for (const p of s.players) {
    if (p.side !== made.side || p.id === made.assist || p.id === scorer.id || p.job !== 'guard' || !fresh(s, p)) continue;
    const gap = dist(p.at, target.at);
    if (gap < nearest && clearOfBall(s, p) && roomForArm(s, p, target) && (!debut || clearPoint(prev, s, p, target, true))) {
      player = p;
      nearest = gap;
    }
  }
  return player && { kind: debut ? 'debut' : 'credit', start: s.tick + 1, player, target };
}

function keep(prev: Snap, s: Snap, cue: Cue): Slot {
  const { start, player, target, kind } = cue;
  if (s.tick >= start + WINDOW_TICKS || !onCourt(s, target) || !fresh(s, player)) return null;
  const p = s.players[player.id]!, other = s.players[target.id]!;
  if (p.job !== player.job || other.job !== target.job || !clearOfBall(s, p) || !roomForArm(s, p, other, s.tick <= start)) return null;
  // Let the arm drop if the two cross. Never swap hands midway through a gesture.
  if ((aim(player, target).x < 0) !== (aim(p, other).x < 0)) return null;
  if (kind === 'debut' && !clearPoint(prev, s, p, other, false)) return null;
  if (kind === 'credit' || kind === 'debut') return s.phase === 'inbound' && s.ball.kind !== 'pass' ? cue : null;
  const by = handler(s), sc = s.screen;
  if (!by || prev.play?.id !== s.play?.id || prev.screen?.start !== sc?.start) return null;
  if (kind === 'warn') {
    if (!sc || sc.by !== other.id || sc.user !== by.id || sc.choice !== prev.screen?.choice || nearPick(s, p)) return null;
    if (sc.choice === 'hedge' && s.players[sc.onBig]!.job !== 'help') return null;
    return planted(prev, p) && dist(p.at, other.at) >= ANIM.contestM ? cue : null;
  }
  if (by.id !== other.id || p.id === sc?.by || (kind === 'call' && sc?.user !== by.id)) return null;
  // Check again after the first steps. Directly in line with the handler,
  // the cutter can cross from one shoulder to the other during the wind-up.
  if (kind === 'cut' && s.tick === start && (planted(prev, p) || !space(s, p, by) || Math.abs(aim(p, by).x) < 10)) return null;
  return s.players.some(d => d.side !== p.side && dist(d.at, p.at) < HOOPS.pass.endM) ? null : cue;
}

function select(prev: Snap, s: Snap, last?: Read, first?: FirstBasket): Read {
  const same = prev.possession === s.possession && prev.offence === s.offence;
  let request = same ? last?.request : undefined;
  let warning = same ? last?.warning : undefined;
  let reply = same ? last?.credit : undefined;
  let waiting: HoopsEvent | undefined;
  const stopped = s.exhibition || !s.clock.running || s.finished || s.changes.length || s.events.some(e =>
    e.kind === 'substitution' || e.kind === 'foul' || e.kind === 'timeout' ||
    (e.kind === 'play' && (e.detail === 'covered' || e.detail === 'late' || e.detail === 'lost')));
  if (stopped) return {
    snap: s, request: request === undefined ? undefined : null,
    warning: warning === undefined ? undefined : null, credit: null,
  };
  if (request) request = keep(prev, s, request);
  if (warning) warning = keep(prev, s, warning);
  if (reply) reply = keep(prev, s, reply);
  const by = handler(s);
  if (by) {
    if (request === undefined) request = ask(prev, s, by);
    if (warning === undefined) warning = warn(prev, s, by);
  } else if (s.phase === 'inbound' && s.ball.kind !== 'pass' && reply === undefined) {
    const pending = same && last?.waiting;
    const made = pending || prev.events.find(e => e.kind === 'make' && !e.free && !e.fouled);
    if (made) {
      const debut = !!pending || !!first?.(made);
      reply = credit(prev, s, made, debut);
      // Allow the pack to clear. Never restart a gesture already shown.
      if (debut && !reply && s.tick - made.tick < WAIT_FOR_SPACE) waiting = made;
    }
  }
  return { snap: s, request, warning, credit: reply, waiting };
}

/** Keep just the two ticks the scene can interpolate. Seek and Highlights step through the
 * same reader as live play. The future half of a pair never supplies an earlier gesture. */
export class OffBall {
  readonly table = new TableWalk();
  private prev: Read | undefined;
  private cur?: Read;
  private lastSeen: Snap | undefined;
  constructor(private readonly first?: FirstBasket) {}

  read(prev: Snap, cur: Snap, history: readonly HoopsEvent[] = [], seen = true): void {
    if (this.cur?.snap === cur) return;
    this.table.read(prev, cur, history);
    this.prev = this.cur?.snap === prev ? this.cur : undefined;
    // The inbound reads the previous tick's make. A cut can land on
    // that very tick, leaving only the inbound in view.
    this.cur = select(prev, cur, this.prev, seen && this.lastSeen === prev ? this.first : undefined);
    this.lastSeen = seen ? cur : undefined;
  }

  show(s: Snap, time: number, bodies: readonly StageBody[], ball: StageBall, calm: boolean): void {
    const state = this.cur?.snap === s ? this.cur : this.prev;
    if (!state || state.snap !== s || !(state.request || state.warning || state.credit)) return;
    for (const cue of [state.request, state.warning, state.credit]) {
      if (!cue || time < cue.start) continue;
      const body = bodies[cue.player.id]!;
      const p = body.picture;
      if (body.away || body.airborne || p.ball || p.weight || p.flair || p.recovery !== undefined || p.swipe || p.seal || p.challenge) continue;
      if (cue.kind === 'warn' ? p.anim !== 'defend' || p.moving : p.anim !== 'idle' && p.anim !== 'run') continue;
      // Leave the actual grip, including a low bounce, clear of the optional arm.
      const up = body.ground - (ball.ground - ball.height);
      if (Math.abs(body.x - ball.x) < 23 && up > 2 && up < 45) continue;
      const v = aim(s.players[cue.player.id]!, s.players[cue.target.id]!);
      const age = time - cue.start;
      const raise = cue.kind === 'cut' ? age * 1.5 : age / 1.2;
      const beat = calm ? 3 : Math.min(3, Math.floor(Math.min(raise, (WINDOW_TICKS - age) / 1.2)));
      // A pointing finger already has a stable direction. Using a separate
      // threshold for the eyes can flash a different head on the same point.
      const point = cue.kind === 'warn' || cue.kind === 'debut';
      const pitch = point ? 15 * clamp(Math.round(Math.atan2(v.y, Math.abs(v.x)) * 12 / Math.PI), -4, 4) : 0;
      const level = point ? Math.abs(pitch) <= 15 : Math.abs(v.y) < Math.abs(v.x) * 0.3;
      p.signal = {
        kind: cue.kind, beat, near: (v.x < 0) !== p.left,
        ...(point && { pitch }),
        gaze: level ? 'side' : v.y < 0 ? 'back' : 'front',
      };
    }
  }
}

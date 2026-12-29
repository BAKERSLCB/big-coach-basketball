// Each trip belongs to a player, not to the place they are leaving. Both sides of
// the handover use the same floor point, even when it falls between two frames.
import { TICK_S } from '../../core/engine';
import { clamp, dist, lerp, type Vec } from '../../core/vec';
import type { Side } from '../court';
import { HOOPS } from '../knobs';
import type { HoopsEvent, HoopsSnapshot as Snap } from '../snapshot';
import { BENCH_OUT } from './art/arena';
import { departingCharge } from './contactWeight';

/** Court metres and metres per second. These move the picture only. */
export const BENCH = {
  seats: 5, from: 3.6, apart: 1.55, coachGap: 2.15,
  waitFrom: 2.9, waitApart: 2.1, waitOut: 1.55,
  offOut: -0.65, returnOut: 0.45, stagger: 1, clearance: 0.95,
  jog: 4.9, walk: 2.4, trudge: 1.65,
} as const;

const out = (side: Side): number => side === 'home' ? -1 : 1;
const fromHalf = (side: Side, m: number): number => HOOPS.court.length / 2 + out(side) * m;
/** Seat zero is nearest halfway. The coach stands between the inside pair and outer three. */
export const seatAt = (side: Side, k: number): Vec => ({
  x: fromHalf(side, BENCH.from + k * BENCH.apart + (k < 2 ? 0 : BENCH.coachGap)),
  y: HOOPS.court.width + BENCH_OUT,
});

export interface Walk {
  kind: 'up' | 'off' | 'back' | 'on';
  at: Vec;
  via: Vec[];
  pace: number;
  gone: number;
  since: number;
  /** Start of the latest moving step. Absent while still waiting to set off. */
  lastStep: number | undefined;
  heading: Vec;
  /** Where he is looking, independent of the avoidance step he just took. */
  aim: Vec;
  disqualified?: boolean;
}

interface Frame {
  snap: Snap;
  seats: number[];
  walks: Map<number, Walk>;
}

// A warning or even a last foul with no eligible replacement isn't an exit.
export function disqualified(e: HoopsEvent, s: Snap): boolean {
  if (e.kind !== 'substitution' || e.detail !== 'fouled-out' || e.man === undefined || e.off === undefined || e.player === undefined) return false;
  const man = s.men[e.off];
  return !!man?.out && !man.hurt && man.place === null && man.side === e.side && s.players[e.player]?.man === e.man;
}

function swap(seats: number[], e: HoopsEvent): number {
  if (e.kind !== 'substitution' || e.man === undefined || e.off === undefined) return -1;
  const chair = seats.indexOf(e.man);
  if (chair >= 0) seats[chair] = e.off;
  return chair;
}

/** A standalone snapshot can lack a recorder. Recover ownership before starting any new trips. */
function open(s: Snap, history: readonly HoopsEvent[]): Frame {
  const seats = (['home', 'away'] as const).flatMap(side => {
    const all = s.men.filter(m => m.side === side);
    return Array.from({ length: BENCH.seats }, (_, i) => all[i + BENCH.seats]?.id ?? -1);
  });
  for (const e of history) {
    if (e.tick > s.tick) break;
    swap(seats, e);
  }
  for (const m of s.men) {
    if (m.place !== null || seats.includes(m.id)) continue;
    const free = seats.findIndex(id => s.men[id]?.side === m.side && s.men[id]!.place !== null);
    if (free >= 0) seats[free] = m.id;
  }
  return { snap: s, seats, walks: new Map() };
}

function trip(kind: Walk['kind'], at: Vec, via: Vec[], pace: number, since: number): Walk {
  const goal = via[0];
  const aim = goal ? { x: goal.x - at.x, y: goal.y - at.y } : { x: 0, y: -1 };
  return { kind, at, via, pace, since, gone: 0, lastStep: undefined, heading: { x: 0, y: 0 }, aim };
}

/** Assign the waiting places in chair order once per whistle. Reserves file
 * in on the outside lane. Returners take the inside, one step farther out
 * along the bench, leaving each replacement a clear step onto the floor. */
function call(s: Snap, seats: number[], walks: Map<number, Walk>): void {
  const order = { home: 0, away: 0 };
  for (const [chair, man] of seats.entries()) {
    const change = s.changes.find(c => c.on === man);
    if (!change) continue;
    const p = s.players[change.player]!;
    const side = p.side;
    const index = order[side]++;
    if (walks.get(man)?.kind === 'up') continue;
    const wait = { x: fromHalf(side, BENCH.waitFrom + index * BENCH.waitApart), y: HOOPS.court.width + BENCH.waitOut };
    const off = { x: wait.x + out(side) * BENCH.stagger, y: HOOPS.court.width + BENCH.offOut };
    const from = walks.get(man)?.at ?? seatAt(side, chair % BENCH.seats);
    walks.set(man, trip('up', from, [{ x: from.x, y: wait.y }, wait], BENCH.jog, s.tick));
    // A timeout can send a replacement straight back while still running
    // on. Start at the visible feet and use the match position only to
    // estimate how much time remains before the official change.
    const leaving = walks.get(p.man)?.at ?? departingCharge(s, p.man) ?? p.at;
    const distance = Math.max(1, dist(p.at, change.at) - HOOPS.subs.reach);
    const pace = clamp(HOOPS.move.fastest * HOOPS.move.run * dist(leaving, off) / distance, BENCH.walk, HOOPS.move.fastest);
    walks.set(p.man, trip('off', leaving, [off], s.men[p.man]!.hurt ? BENCH.walk : pace, s.tick));
  }
}

// A short whistle can leave the first mark on court still to reach
// before the three remaining legs (join the lane, file along it, sit).
const approaching = (w: Walk): boolean => w.kind === 'off' || (w.kind === 'back' && w.via.length > 3);

// The staggered marks leave a gap for each reserve to run through.
// Protect it from the time he is called until he crosses the return lane.
function crossing(w: Walk): number | undefined {
  if (w.kind === 'up') return (w.via[w.via.length - 1] ?? w.at).x;
  if (w.kind === 'on' && w.at.y <= HOOPS.court.width + BENCH.offOut) return undefined;
  return approaching(w) ? (w.via[0] ?? w.at).x : w.at.x;
}

// A sideline inbound can fall right in the lane. Keep it open through
// the pickup and pass, even once the inbounder has finished his walk.
function inboundSpot(s: Snap): Vec | undefined {
  if (s.phase !== 'inbound') return;
  const b = s.ball;
  if (b.kind === 'loose') return b.to;
  if (b.kind === 'held') return s.players[b.by]!.at;
  if (b.kind === 'pass') return s.players[b.passer]!.at;
  return undefined;
}

const finalSeat = (w: Walk): Vec | undefined => w.kind === 'back' && w.via.length === 1 ? w.via[0] : undefined;
const linedUp = (at: Vec, seat: Vec): boolean => Math.abs(at.x - seat.x) <= BENCH.apart - BENCH.clearance;

// A second whistle can put two returners in the opposite order to their
// chairs. Keep the one nearer the court on the inside as they pass. Stay
// in front of the seated row until there is room to turn into this chair.
function seatApproach(at: Vec, seat: Vec, walks: Map<number, Walk>): Vec {
  for (const other of walks.values()) {
    const next = finalSeat(other);
    if (next && at.y < other.at.y && (at.x - other.at.x) * (seat.x - next.x) < 0) {
      return { x: seat.x, y: HOOPS.court.width + BENCH.returnOut };
    }
  }
  return linedUp(at, seat) ? seat : { x: seat.x, y: HOOPS.court.width + BENCH.waitOut };
}

// Leave a reserve room for the first step through the gap, then only
// hold it while he is moving through. He can be boxed in himself.
function crossingNow(w: Walk, walks: Map<number, Walk>, tick: number): boolean {
  for (const other of walks.values()) {
    if (other.kind !== 'on' || other.at.y <= HOOPS.court.width + BENCH.offOut) continue;
    if (Math.abs(other.at.x - w.at.x) >= BENCH.clearance + w.pace * TICK_S) continue;
    if (tick <= other.since + 1 || other.heading.y < 0) return true;
  }
  return false;
}

function clearStep(w: Walk, to: Vec, walks: Map<number, Walk>, inbound?: Vec): Vec {
  const seat = finalSeat(w);
  const free = (at: Vec): boolean => {
    if (seat && at.y > seat.y - BENCH.clearance && !linedUp(at, seat) && at.y >= w.at.y) return false;
    if (inbound && dist(at, inbound) < BENCH.clearance && dist(at, inbound) < dist(w.at, inbound)) return false;
    for (const other of walks.values()) {
      if (other === w) continue;
      if (w.kind === 'back' && w.via.length === 2) {
        const x = crossing(other);
        if (x !== undefined && Math.abs(at.x - x) < BENCH.clearance && Math.abs(at.x - x) < Math.abs(w.at.x - x)) return false;
      }
      const gap = dist(at, other.at);
      if (gap < BENCH.clearance && gap < dist(w.at, other.at)) return false;
    }
    return true;
  };
  if (free(to)) return to;
  if (w.kind === 'on' || approaching(w) || seat) {
    const dx = to.x - w.at.x;
    const dy = to.y - w.at.y;
    // Someone already on the sideline can step inward a little at a
    // time. Requiring the whole clearance in one step would trap them.
    const line = Math.max(w.at.y, HOOPS.court.width + BENCH.offOut);
    for (const angle of [0.65, -0.65, 1.25, -1.25, 1.7, -1.7]) {
      const x = w.at.x + dx * Math.cos(angle) - dy * Math.sin(angle);
      const y = w.at.y + dy * Math.cos(angle) + dx * Math.sin(angle);
      if ((w.kind === 'on' || seat || y <= line) && free({ x, y })) return { x, y };
    }
  }
  return w.at;
}

function step(w: Walk, walks: Map<number, Walk>, goal: Vec, tick: number, inbound?: Vec): void {
  // Track the mark or chair, not the sidestep around a teammate. Inside
  // the final gap he may shuffle past it several times while waiting.
  const gap = dist(w.at, goal);
  if (gap >= BENCH.clearance) w.aim = { x: goal.x - w.at.x, y: goal.y - w.at.y };
  const seat = finalSeat(w);
  if (seat) goal = seatApproach(w.at, seat, walks);
  const far = seat ? dist(w.at, goal) : gap;
  const to = clearStep(w, far <= w.pace * TICK_S ? goal : lerp(w.at, goal, w.pace * TICK_S / far), walks, inbound);
  // The lane is single file. When it jams, keep the chair and approach
  // it through the space in front of the bench, still one stride at a time.
  if (to === w.at && w.kind === 'back' && w.via.length > 1 && !crossingNow(w, walks, tick)) w.via = w.via.slice(-1);
  const distance = dist(w.at, to);
  if (distance > 0) w.lastStep = tick - 1;
  w.gone += distance;
  w.heading = { x: to.x - w.at.x, y: to.y - w.at.y };
  w.at = to;
  if (to === w.via[0]) w.via = w.via.slice(1);
}

function advance(last: Frame, s: Snap): Frame {
  if (!s.changes.length && !last.walks.size && !s.events.some(e => e.kind === 'substitution')) {
    return { ...last, snap: s };
  }
  const seats = last.seats.slice();
  const walks = new Map<number, Walk>();
  for (const [id, w] of last.walks) walks.set(id, { ...w });
  for (const e of s.events) {
    const chair = swap(seats, e);
    if (chair < 0) continue;
    const off = walks.get(e.off!);
    const on = walks.get(e.man!);
    // A player within reach at the whistle can go straight off, with
    // no intervening snapshot of the call. Start both from where they were.
    const seat = seatAt(e.side, chair % BENCH.seats);
    const from = off?.at ?? last.snap.players.find(p => p.man === e.off)?.at;
    if (!from) continue;
    const y = HOOPS.court.width + BENCH.returnOut;
    const way = off?.via ?? [];
    const via = [...way, { x: (way[0] ?? from).x, y }, { x: seat.x, y }, seat];
    const out = disqualified(e, s);
    const pace = out || s.men[e.off!]!.hurt ? BENCH.trudge : BENCH.walk;
    walks.set(e.off!, { ...trip('back', from, via, pace, e.tick), disqualified: out });
    walks.set(e.man!, trip('on', on?.at ?? seat, [], HOOPS.move.fastest, e.tick));
  }
  if (s.changes.length) call(s, seats, walks);
  const spot = inboundSpot(s);
  const arrived: number[] = [];
  for (const [id, w] of walks) {
    if (w.since === s.tick) continue;
    const push = w.kind === 'off' && departingCharge(s, id);
    if (push) {
      const gap = dist(w.at, push);
      const stride = HOOPS.move.fastest * TICK_S;
      w.at = gap <= stride ? push : lerp(w.at, push, stride / gap);
    } else if (w.kind === 'on') {
      const player = s.players[s.men[id]!.place!]!;
      const inside = HOOPS.court.width - 1.8;
      const inbound = player.job === 'inbound' || (s.ball.kind === 'held' && s.ball.by === player.id)
        || (s.ball.kind === 'loose' && s.ball.chaser === player.id);
      // Cross between the staggered returners before cutting diagonally
      // to the new spot. Running along their lane can trap all three.
      const cross = HOOPS.court.width + BENCH.offOut;
      let target = player.at;
      if (!s.clock.running && !inbound) {
        if (w.at.y > cross) target = { x: w.at.x, y: cross };
        else if (player.at.y > inside) target = { x: player.at.x, y: inside };
      }
      step(w, walks, target, s.tick);
      if (w.at === player.at) arrived.push(id);
    } else if (w.via.length) {
      step(w, walks, w.via[0]!, s.tick, w.kind === 'back' ? spot : undefined);
      if (!w.via.length && w.kind === 'back') walks.delete(id);
    }
  }
  // Keep the spot occupied for everyone else taking this same step.
  for (const id of arrived) walks.delete(id);
  return { snap: s, seats, walks };
}

/** Read at the match's fixed step, including skipped ticks and the replay
 * inside a seek. Keep only the pair that can be on screen. */
export class TableWalk {
  private prev?: Frame;
  private cur?: Frame;

  read(prev: Snap, cur: Snap, history: readonly HoopsEvent[]): void {
    if (this.cur?.snap === cur) return;
    this.prev = this.cur?.snap === prev ? this.cur : open(prev, history);
    if (prev.changes.length && !this.prev.walks.size) call(prev, this.prev.seats, this.prev.walks);
    this.cur = advance(this.prev, cur);
  }

  frame(s: Snap): Frame {
    if (this.cur?.snap === s) return this.cur;
    if (this.prev?.snap === s) return this.prev;
    // A new stage needs its reserves before it draws a frame. Leave a
    // shared reader intact when another scene is already following play.
    return open(s, []);
  }

  /** Interpolate by identity across the exact tick the shirt changes places. */
  walk(s: Snap, time: number, man: number): Walk | undefined {
    const w = this.frame(s).walks.get(man);
    if (!w || s === this.cur!.snap) return w;
    const next = this.cur!;
    const m = next.snap.men[man]!;
    const to = next.walks.get(man)?.at ?? (m.place === null
      ? seatAt(m.side, next.seats.indexOf(man) % BENCH.seats)
      : next.snap.players[m.place]!.at);
    const t = time - s.tick;
    const distance = dist(w.at, to);
    return { ...w, at: lerp(w.at, to, t), gone: w.gone + t * distance, lastStep: distance > 0 ? s.tick : w.lastStep };
  }
}
